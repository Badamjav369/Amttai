// The mouth-watering burger: raw WebGL2, no library. One full-screen triangle; the fragment shader ray-marches
// a burger made of distance functions (sesame bun, patty, melting cheese, tomato, lettuce) whose cheese corners
// sag and DRIP — a drop swells, lets go and falls, again and again — with warm steam and glints on top.
// It is loaded late (see home.js), draws only while it is on screen, lowers its own resolution if the device is
// slow, and the picture under it (assets/burger.webp, a render of this same burger) stays when WebGL is not available.

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSpin;
uniform vec2 uTilt;
uniform float uSoft;
out vec4 fragColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float sdRoundCyl(vec3 p, float r, float h, float rr) {
  vec2 d = vec2(length(p.xz) - r + rr, abs(p.y) - h + rr);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - rr;
}
float sdEllipsoid(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdVCap(vec3 p, float len, float r) { p.y -= clamp(p.y, -len, 0.0); return length(p) - r; }
vec2 opU(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

// look: 1.0 = soft, clay-like (matches the flat cards); 0.0 = realistic; in between = a mix. Set from JS: mountBurger(stage, { soft })
#define SOFT uSoft
const float TAU4 = 4.0;

// one drip at a tongue of cheese: a bulb swells, stretches, lets go, falls onto the plate and is gone; then again
float drip(vec3 d, float phase, float speed) {
  float s = fract(uTime * speed + phase);
  float grow = smoothstep(0.0, 0.72, s);
  float cut = smoothstep(0.72, 0.78, s);
  float len = (0.015 + 0.17 * grow) * (1.0 - 0.9 * cut);
  float strand = sdVCap(d, len, mix(0.05, 0.034, grow));
  float bulb = length(d + vec3(0.0, len, 0.0)) - (0.045 + 0.04 * grow * (1.0 - cut));
  float res = smin(strand, bulb, 0.06);
  if (s > 0.74) {
    float f = clamp((s - 0.74) / 0.26, 0.0, 1.0);
    float r = 0.052 * (1.0 - smoothstep(0.55, 1.0, f)) + 0.0004;
    res = min(res, sdEllipsoid(d + vec3(0.0, 0.2 + f * f * 0.3, 0.0), vec3(r, r * (1.0 + 0.8 * f), r)));
  }
  return res;
}

// ids: 1 bottom bun, 2 top bun, 3 patty, 4 cheese, 5 tomato, 6 lettuce, 7 sauce, 8 plate
vec2 map(vec3 p) {
  vec3 q = p;
  q.xz = rot(uSpin) * q.xz;

  float ang = atan(q.z, q.x);
  float rA = length(q.xz);

  // plate, top face at y = -0.80, with a raised rim
  float plate = sdRoundCyl(q - vec3(0.0, -0.86, 0.0), 1.62, 0.06, 0.05);
  plate = smin(plate, length(vec2(rA - 1.5, q.y + 0.8)) - 0.04, 0.05);
  vec2 res = vec2(plate, 8.0);

  res = opU(res, vec2(sdRoundCyl(q - vec3(0.0, -0.645, 0.0), 0.98, 0.155, 0.13), 1.0));

  float sauceR = 1.0 + 0.03 * sin(atan(q.z, q.x) * 7.0 + 1.0);
  res = opU(res, vec2(length(vec2(length(q.xz) - sauceR + 0.04, (q.y + 0.5) * 1.6)) - 0.075, 7.0));
  float pat = sdRoundCyl(q - vec3(0.0, -0.36, 0.0), 1.04, 0.15, 0.09) + 0.012 * (1.0 - SOFT) * sin(q.x * 17.0) * sin(q.z * 15.0) * sin(q.y * 21.0 + 1.0);
  res = opU(res, vec2(pat, 3.0));

  // melted cheese: a thin skin over the patty that runs down the side in four tongues
  float lobe = 0.5 + 0.5 * cos(TAU4 * ang);
  float sag = 0.31 + 0.02 * sin(uTime * 0.9);
  float hem = -0.265 - sag * lobe * lobe - 0.012 * sin(ang * 9.0);
  float cs = sdRoundCyl(q - vec3(0.0, -0.52, 0.0), 1.075, 0.34, 0.125);
  float ch = smax(abs(cs + 0.03) - 0.03, hem - q.y, 0.045);
  float near = sdRoundCyl(q - vec3(0.0, -0.8, 0.0), 1.4, 0.5, 0.0);
  if (near < 0.15) {
    float dr = drip(q - vec3(1.075, -0.575, 0.0), 0.00, 0.21);
    dr = min(dr, drip(q - vec3(0.0, -0.575, 1.075), 0.27, 0.17));
    dr = min(dr, drip(q - vec3(-1.075, -0.575, 0.0), 0.55, 0.23));
    dr = min(dr, drip(q - vec3(0.0, -0.575, -1.075), 0.81, 0.19));
    ch = smin(ch, dr, 0.06);
  }
  res = opU(res, vec2(ch, 4.0));

  res = opU(res, vec2(sdRoundCyl(q - vec3(0.05, -0.1, 0.0), 0.98, 0.05, 0.035), 5.0));

  float rad = length(q.xz);
  float ruffle = (0.055 * sin(ang * 11.0 + rad * 5.0) + 0.04 * sin(ang * 17.0 - rad * 7.0)) * (1.0 - 0.45 * SOFT) * smoothstep(0.5, 1.15, rad);
  res = opU(res, vec2(sdRoundCyl(vec3(q.x, q.y - ruffle, q.z), 1.17, 0.022, 0.018) * 0.7, 6.0));

  vec3 b = q - vec3(0.0, 0.04, 0.0);
  res = opU(res, vec2(smax(sdEllipsoid(b, vec3(1.04, 0.74, 1.04)), -b.y, 0.05), 2.0));
  return res;
}

vec3 calcNormal(vec3 p) {
  vec2 e = vec2(1.0, -1.0) * 0.0016;
  return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}
float calcAO(vec3 p, vec3 n) {
  float occ = 0.0, sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float hr = 0.02 + 0.12 * float(i);
    occ += (hr - map(p + n * hr).x) * sca;
    sca *= 0.8;
  }
  return clamp(1.0 - 2.0 * occ, 0.0, 1.0);
}
float softShadow(vec3 ro, vec3 rd) {
  float res = 1.0, t = 0.03;
  for (int i = 0; i < 20; i++) {
    float h = map(ro + rd * t).x;
    res = min(res, 9.0 * h / t);
    t += clamp(h, 0.02, 0.22);
    if (res < 0.01 || t > 3.0) break;
  }
  res = clamp(res, 0.0, 1.0);
  return res * res * (3.0 - 2.0 * res);
}

vec3 env(vec3 d) {
  vec3 c = mix(vec3(1.0, 0.55, 0.36), vec3(1.0, 0.93, 0.85), smoothstep(-0.3, 0.7, d.y));
  c += vec3(1.0, 0.95, 0.85) * pow(max(dot(d, normalize(vec3(-0.5, 0.8, 0.7))), 0.0), 24.0) * 1.4;
  return c;
}

vec3 baseCol(float id) {
  if (id < 1.5) return vec3(0.7, 0.4, 0.14);
  if (id < 2.5) return vec3(0.75, 0.4, 0.12);
  if (id < 3.5) return vec3(0.2, 0.09, 0.05);
  if (id < 4.5) return vec3(1.0, 0.55, 0.05);
  if (id < 5.5) return vec3(0.8, 0.1, 0.06);
  if (id < 6.5) return vec3(0.4, 0.72, 0.16);
  if (id < 7.5) return vec3(0.95, 0.76, 0.52);
  return vec3(0.95, 0.92, 0.88);
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float id) {
  vec3 q = p;
  q.xz = rot(uSpin) * q.xz;
  vec3 alb = baseCol(id);
  float spec = 0.3, gloss = 24.0, wrap = 0.0, seedAO = 1.0, seedMask = 0.0;

  if (id < 1.5) {
    alb = mix(vec3(0.42, 0.19, 0.05), vec3(0.74, 0.43, 0.16), smoothstep(-0.78, -0.5, q.y));
    alb *= 0.85 + 0.3 * vnoise(q.xz * 4.0 + q.y * 3.0);
    spec = 0.15; gloss = 12.0; wrap = 0.35;
  } else if (id < 2.5) {
    float h = smoothstep(0.0, 0.4, q.y - 0.04);
    alb = mix(vec3(0.88, 0.5, 0.16), vec3(0.66, 0.26, 0.05), h);
    alb *= 0.82 + 0.36 * vnoise(q.xz * 3.2 + 4.0) * vnoise(q.xz * 7.0);
    if (n.y > 0.25) {
      vec2 sp = q.xz * 8.0;
      vec2 cid = floor(sp);
      vec2 f = fract(sp) - 0.5 - (vec2(hash(cid + 3.7), hash(cid + 9.1)) - 0.5) * 0.4;
      f = rot(hash(cid) * 6.28) * f;
      float seed = smoothstep(0.3, 0.2, length(f * vec2(1.0, 2.2))) * step(0.4, hash(cid + 1.3));
      float ring = smoothstep(0.42, 0.26, length(f * vec2(1.0, 1.6))) * (1.0 - seed) * step(0.4, hash(cid + 1.3));
      alb = mix(alb, vec3(0.97, 0.88, 0.66), seed);
      seedMask = seed;
      seedAO = 1.0 - 0.3 * ring;
    }
    spec = 0.65; gloss = 70.0; wrap = 0.3;
  } else if (id < 3.5) {
    float nz = vnoise(q.xz * 10.0 + q.y * 8.0);
    alb = mix(vec3(0.13, 0.055, 0.03), vec3(0.34, 0.17, 0.09), nz) * (0.8 + 0.4 * hash(floor(q.xz * 14.0) + floor(q.y * 14.0)));
    spec = 0.4; gloss = 10.0;
  } else if (id < 4.5) {
    alb = vec3(1.0, 0.4, 0.02) * (0.92 + 0.16 * vnoise(q.xz * 5.0));
    spec = 1.0; gloss = 90.0; wrap = 0.55;
  } else if (id < 5.5) {
    alb = mix(vec3(0.72, 0.08, 0.05), vec3(0.95, 0.2, 0.1), vnoise(q.xz * 6.0));
    spec = 0.9; gloss = 60.0; wrap = 0.3;
  } else if (id < 6.5) {
    float e = smoothstep(0.5, 1.15, length(q.xz));
    alb = mix(vec3(0.12, 0.4, 0.04), vec3(0.5, 0.78, 0.18), e * (0.5 + 0.5 * n.y));
    spec = 0.4; gloss = 28.0; wrap = 0.6;
  } else if (id < 7.5) {
    alb = vec3(0.96, 0.76, 0.5);
    spec = 0.9; gloss = 50.0; wrap = 0.5;
  } else {
    alb = vec3(0.97, 0.93, 0.88);
    spec = 0.7; gloss = 70.0;
  }


  // soft, clay-like look: flat friendly colors, wide gentle light, almost no gloss
  if (SOFT > 0.0) {
    vec3 clay = vec3(0.0);
    if (id < 1.5) clay = mix(vec3(0.7, 0.38, 0.12), vec3(0.86, 0.52, 0.2), smoothstep(-0.78, -0.5, q.y));
    else if (id < 2.5) {
      clay = mix(vec3(0.9, 0.55, 0.2), vec3(0.72, 0.34, 0.09), smoothstep(0.0, 0.5, q.y - 0.04));
      clay = mix(clay, vec3(0.95, 0.86, 0.64), seedMask);
    }
    else if (id < 3.5) clay = mix(vec3(0.26, 0.12, 0.07), vec3(0.4, 0.22, 0.13), 0.5 + 0.5 * n.y);
    else if (id < 4.5) clay = vec3(1.0, 0.55, 0.04);
    else if (id < 5.5) clay = vec3(0.88, 0.2, 0.13);
    else if (id < 6.5) clay = mix(vec3(0.22, 0.58, 0.1), vec3(0.5, 0.82, 0.25), smoothstep(0.5, 1.15, length(q.xz)));
    else if (id < 7.5) clay = vec3(0.98, 0.78, 0.5);
    else clay = vec3(1.0, 0.97, 0.93);
    alb = mix(alb, clay, SOFT);
    spec *= mix(1.0, 0.5, SOFT);
    gloss = mix(gloss, min(gloss, 14.0), SOFT);
    wrap = mix(wrap, 0.8, SOFT);
  }

  vec3 l1 = normalize(vec3(-0.5, 0.8, 0.7));
  vec3 l2 = normalize(vec3(0.6, 0.3, -0.8));
  float dif1 = clamp((dot(n, l1) + wrap) / (1.0 + wrap), 0.0, 1.0);
  float dif2 = clamp((dot(n, l2) + wrap) / (1.0 + wrap), 0.0, 1.0);
  float ao = calcAO(p, n) * seedAO;
  float sh = mix(softShadow(p + n * 0.012, l1), 1.0, 0.4 * SOFT);
  vec3 amb = mix(vec3(0.95, 0.5, 0.33), vec3(0.7, 0.78, 1.0), 0.5 + 0.5 * n.y);
  float ndv = max(dot(n, -rd), 0.0);
  float fre = pow(1.0 - ndv, 5.0);
  vec3 h = normalize(l1 - rd);
  float sp = pow(max(dot(n, h), 0.0), gloss) * spec;

  vec3 col = alb * (vec3(1.0, 0.9, 0.75) * mix(1.15, 0.8, SOFT) * dif1 * sh + vec3(1.0, 0.65, 0.45) * mix(0.4, 0.35, SOFT) * dif2 + amb * mix(0.2, 0.42, SOFT) * ao);
  if (id > 3.5 && id < 4.5) col += vec3(0.8, 0.3, 0.0) * 0.28 * (1.0 - dif1) * ao;
  col += vec3(1.0, 0.96, 0.88) * sp * 1.3 * (0.35 + 0.65 * sh);
  col += env(reflect(rd, n)) * (0.03 + 0.5 * fre) * spec * (0.4 + 0.6 * ao);
  // contact darkening and the burger's shadow on the plate
  if (id > 7.5) col *= 0.45 + 0.55 * smoothstep(0.25, 1.4, length(q.xz));
  return col;
}

float steam(vec2 uv, float t) {
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y = uv.y - 0.5;
    float wob = 0.07 * sin(y * 7.0 - t * 1.6 + fi * 2.1) + 0.04 * sin(y * 13.0 - t * 2.3 + fi);
    float w = 0.05 + max(y, 0.0) * 0.12;
    float m = smoothstep(w, 0.0, abs(uv.x - (fi - 1.0) * 0.3 - wob));
    float fade = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.34, 0.5, y));
    s += m * fade * (0.5 + 0.5 * sin(y * 9.0 - t * 2.0 + fi * 1.7)) * 0.55;
  }
  return clamp(s, 0.0, 1.0) * 0.5;
}

float sparkle(vec2 p, float s) {
  p = abs(p) / max(s, 0.0001);
  float d = min(p.x * 8.0 + p.y, p.y * 8.0 + p.x);
  return smoothstep(1.0, 0.0, d) * 0.9 + smoothstep(0.4, 0.0, length(p)) * 0.4;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  vec3 ta = vec3(0.0, -0.3, 0.0);
  float yaw = uTilt.x * 0.3;
  float elev = 0.3 + uTilt.y * 0.1;
  vec3 ro = ta + 4.5 * vec3(sin(yaw) * cos(elev), sin(elev), cos(yaw) * cos(elev));
  vec3 fw = normalize(ta - ro);
  vec3 rt = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(rt, fw);
  vec3 rd = normalize(uv.x * rt + uv.y * up + 2.4 * fw);

  vec3 col = vec3(0.0);
  float a = 0.0;

  vec3 oc = ro - vec3(0.0, -0.45, 0.0);
  float bq = dot(oc, rd);
  float disc = bq * bq - (dot(oc, oc) - 2.3 * 2.3);
  if (disc > 0.0) {
    float sq = sqrt(disc);
    float t = max(-bq - sq, 0.0);
    float tmax = -bq + sq;
    float md = 1e9, mid = 0.0, hitId = -1.0;
    for (int i = 0; i < 90; i++) {
      vec2 h = map(ro + rd * t);
      float ang = h.x / t;
      if (ang < md) { md = ang; mid = h.y; }
      if (h.x < 0.0011 * t) { hitId = h.y; break; }
      t += h.x * 0.85;
      if (t > tmax) break;
    }
    float px = 0.8 / uRes.y;
    if (hitId > 0.0) {
      vec3 p = ro + rd * t;
      col = shade(p, calcNormal(p), rd, hitId);
      a = 1.0;
    } else if (md < px * 1.5) {
      a = 1.0 - md / (px * 1.5);
      col = baseCol(mid) * 0.5;
    }
  }

  // filmic tone map, then sRGB
  col = max(col * mix(0.85, 0.8, SOFT), 0.0);
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
  col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.08);

  vec3 rgb = col * a;
  float alpha = a;
  float st = steam(uv, uTime);
  rgb += vec3(1.0, 0.98, 0.96) * st * (1.0 - alpha);
  alpha += st * (1.0 - alpha);

  float tw = uTime * 2.2;
  float spk = sparkle(uv - vec2(-0.42, 0.42), 0.075 * pow(0.5 + 0.5 * sin(tw), 3.0))
            + sparkle(uv - vec2(0.62, 0.12), 0.06 * pow(0.5 + 0.5 * sin(tw + 2.1), 3.0))
            + sparkle(uv - vec2(-0.72, -0.12), 0.055 * pow(0.5 + 0.5 * sin(tw + 4.0), 3.0));
  rgb += vec3(1.0) * spk;
  alpha = clamp(alpha + spk, 0.0, 1.0);

  fragColor = vec4(rgb, alpha);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

// stage: an element holding a <canvas> (and the SVG burger under it). Returns { destroy } or null without WebGL2.
export function mountBurger(stage, { staticTime = null, soft = 0 } = {}) {
  const canvas = stage.querySelector("canvas");
  const gl = canvas && canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;

  const still = staticTime != null || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frozenAt = staticTime ?? 3.1;

  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  const uni = {};
  let scale = 1;
  let raf = 0;
  let running = false;
  let visible = true;
  let alive = true;
  let tiltX = 0, tiltY = 0, goalX = 0, goalY = 0;
  const t0 = performance.now();
  let slow = 0, frames = 0, last = 0, warmup = 30;

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale;
    const w = Math.max(64, Math.round(stage.clientWidth * dpr));
    const h = Math.max(64, Math.round(stage.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const draw = (seconds) => {
    tiltX += (goalX - tiltX) * 0.06;
    tiltY += (goalY - tiltY) * 0.06;
    gl.useProgram(program);
    gl.uniform2f(uni.res, canvas.width, canvas.height);
    gl.uniform1f(uni.time, seconds);
    gl.uniform1f(uni.spin, 0.5); // the burger no longer turns; only the camera follows the mouse a little
    gl.uniform2f(uni.tilt, tiltX, tiltY);
    gl.uniform1f(uni.soft, soft);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (warmup > 0) warmup--; // the first frames include shader warm-up: they are not measured
    else if (last) {
      // too slow (more than ~24 ms a frame over 40 frames): draw fewer pixels
      slow += now - last;
      if (++frames === 40) {
        if (slow / frames > 24 && scale > 0.5) { scale *= 0.8; resize(); }
        slow = 0; frames = 0;
      }
    }
    last = now;
    draw((now - t0) / 1000 + 2);
  };
  const play = () => {
    if (running || still || !alive || !visible || document.hidden) return;
    running = true; last = 0; raf = requestAnimationFrame(frame);
  };
  const pause = () => { running = false; cancelAnimationFrame(raf); };

  const onMove = (e) => {
    goalX = (e.clientX / innerWidth) * 2 - 1;
    goalY = -((e.clientY / innerHeight) * 2 - 1);
  };
  const onVisibility = () => (document.hidden ? pause() : play());
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visible ? play() : pause(); });
  const resizer = new ResizeObserver(() => { if (alive) { resize(); if (still) draw(frozenAt); } });
  const onLost = (e) => { e.preventDefault(); destroy(); };

  function start() {
    if (!alive) return;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("burger shader:", gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(program));
      return destroy();
    }
    uni.res = gl.getUniformLocation(program, "uRes");
    uni.time = gl.getUniformLocation(program, "uTime");
    uni.spin = gl.getUniformLocation(program, "uSpin");
    uni.tilt = gl.getUniformLocation(program, "uTilt");
    uni.soft = gl.getUniformLocation(program, "uSoft");
    resize();
    draw(still ? frozenAt : 2);
    requestAnimationFrame(() => stage.classList.add("is-live"));
    observer.observe(stage);
    resizer.observe(stage);
    addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("webglcontextlost", onLost);
    play();
  }

  // compile on another thread when the browser can, so the page never stalls
  const waitForCompile = () => {
    if (!alive) return;
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return void setTimeout(waitForCompile, 30);
    start();
  };
  waitForCompile();

  function destroy() {
    if (!alive) return;
    alive = false;
    pause();
    observer.disconnect();
    resizer.disconnect();
    removeEventListener("pointermove", onMove);
    document.removeEventListener("visibilitychange", onVisibility);
    stage.classList.remove("is-live");
  }
  return { destroy };
}
