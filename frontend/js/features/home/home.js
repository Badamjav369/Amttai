// Home page behavior: the category chips and the WebGL burger. The page is drawn by views/home.js; save buttons
// and cards are started by the shell.
import { initScrollers } from "../../components/category-card.js";

export function init() {
  initScrollers();

  // a category opens the Recipes page filtered by it (the search field submits there on its own)
  document.querySelector(".cat-row").addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (chip) location.href = chip.dataset.cat === "all" ? "/recipes" : `/recipes?cat=${chip.dataset.cat}`;
  });

  mountBurgerLater([...document.querySelectorAll(".stage")]);
}

// The burger is the heaviest part of the page, so it is loaded late: on the first touch, or 3.5 s after load.
function mountBurgerLater(stages) {
  let started = false;
  const events = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
  const start = async () => {
    if (started) return;
    started = true;
    for (const name of events) removeEventListener(name, start);
    try {
      const { mountBurger } = await import("./burger-gl.js");
      for (const stage of stages) mountBurger(stage);
    } catch (err) {
      console.warn("burger:", err); // the drawn burger stays
    }
  };
  for (const name of events) addEventListener(name, start, { passive: true });
  setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : start()), 3500);
}
