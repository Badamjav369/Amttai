// The crop window for a recipe photo: the picture sits under a fixed frame (same shape as the photo on the recipe
// page); drag it, zoom with the slider, the wheel or +/− and the arrow keys, then keep what is inside the frame.
// The kept part is drawn to a canvas, at most `width` pixels wide, and comes back as WebP (JPEG where the browser cannot
// write WebP): a 5 MB phone photo leaves as about 100–300 KB, so the upload, the photo store and every page stay light.
//   const file = await cropPhoto(original);   // a File, or null when the person cancelled
//   cropPhoto(original, { shape: "round", width: 600 })   // another frame (.crop--round, .crop--cover), a smaller file
// The frame's shape is set in CSS (.crop); this reads it from the page.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";

const OUT_WIDTH = 1200;
const MAX_ZOOM = 4;

export function cropPhoto(file, { shape = "", width = OUT_WIDTH } = {}) {
  const opener = document.activeElement;
  const url = URL.createObjectURL(file);
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--crop";
  dialog.setAttribute("aria-labelledby", "crop-title");
  dialog.innerHTML = html`
    <form method="dialog" class="dialog__box">
      <h2 class="dialog__title" id="crop-title">${t("crop.title")}</h2>
      <div class="crop${shape ? ` crop--${shape}` : ""}" tabindex="0" aria-label="${t("crop.title")}"><img class="crop__img" alt="" draggable="false"></div>
      <input class="crop__zoom" type="range" min="1" max="${MAX_ZOOM}" step="0.01" value="1" aria-label="${t("crop.zoom")}">
      <div class="dialog__actions">
        <button class="btn btn--soft" value="cancel">${t("action.cancel")}</button>
        <button class="btn btn--primary" value="ok" disabled>${t("crop.apply")}</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const stage = dialog.querySelector(".crop");
  const img = dialog.querySelector(".crop__img");
  const zoom = dialog.querySelector(".crop__zoom");
  const ok = dialog.querySelector('[value="ok"]');
  let W = 0, H = 0, nw = 0, nh = 0, base = 1, z = 1, x = 0, y = 0;

  const scale = () => base * z;
  const draw = () => {
    const s = scale();
    x = Math.min(0, Math.max(W - nw * s, x)); // the picture always covers the whole frame
    y = Math.min(0, Math.max(H - nh * s, y));
    img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
  // zoom around a point of the frame (its middle by default), so that point stays where it is
  const setZoom = (next, cx = W / 2, cy = H / 2) => {
    const s0 = scale();
    const px = (cx - x) / s0;
    const py = (cy - y) / s0;
    z = Math.min(MAX_ZOOM, Math.max(1, next));
    x = cx - px * scale();
    y = cy - py * scale();
    zoom.value = z;
    draw();
  };

  img.addEventListener("load", () => {
    W = stage.clientWidth;
    H = stage.clientHeight;
    nw = img.naturalWidth;
    nh = img.naturalHeight;
    base = Math.max(W / nw, H / nh);
    img.style.width = `${nw}px`;
    img.style.height = `${nh}px`;
    x = (W - nw * base) / 2;
    y = (H - nh * base) / 2;
    draw();
    ok.disabled = false;
  });
  img.addEventListener("error", () => dialog.close("broken"));
  img.src = url;

  let drag = null;
  stage.addEventListener("pointerdown", (e) => {
    drag = { px: e.clientX, py: e.clientY };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag) return;
    x += e.clientX - drag.px;
    y += e.clientY - drag.py;
    drag = { px: e.clientX, py: e.clientY };
    draw();
  });
  for (const name of ["pointerup", "pointercancel"]) stage.addEventListener(name, () => (drag = null));
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    setZoom(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    const step = 20;
    const move = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (move) {
      x += move[0];
      y += move[1];
      draw();
    } else if (e.key === "+" || e.key === "=") setZoom(z + 0.2);
    else if (e.key === "-") setZoom(z - 0.2);
    else return;
    e.preventDefault();
  });
  zoom.addEventListener("input", () => setZoom(Number(zoom.value)));

  dialog.showModal();
  return new Promise((resolve) => {
    const finish = (value) => {
      URL.revokeObjectURL(url);
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      resolve(value);
    };
    dialog.addEventListener("close", () => {
      if (dialog.returnValue === "broken") return finish(file); // not a picture the browser can open: let the checks speak
      if (dialog.returnValue !== "ok") return finish(null);
      const s = scale();
      const outW = Math.min(width, Math.round(W / s));
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = Math.round((outW * H) / W);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; // a PNG with see-through parts gets a white back, not black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, -x / s, -y / s, W / s, H / s, 0, 0, canvas.width, canvas.height);
      // WebP first; a browser that cannot write it hands back a PNG (bigger), so then JPEG
      const save = (type, quality, next) =>
        canvas.toBlob((blob) => (blob?.type === type ? finish(new File([blob], `photo.${type.split("/")[1]}`, { type })) : next ? next() : finish(file)), type, quality);
      save("image/webp", 0.85, () => save("image/jpeg", 0.88));
    });
  });
}
