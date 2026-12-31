// Weaves the fabric and paper textures once at startup, so there are no image files to load.
// Each tile is only light and shadow on transparent, so it can lie over any colour.
const N = 192; // device pixels; shown at half size, so threads stay crisp on a phone

function random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Smooth noise that repeats seamlessly, with cells of sx by sy pixels. Range -1..1. */
function noise(seed, sx, sy) {
  const r = random(seed), w = N / sx, h = N / sy, g = Float32Array.from({ length: w * h }, () => r() * 2 - 1);
  return (x, y) => {
    const fx = x / sx, fy = y / sy, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
    const at = (i, j) => g[(j % h) * w + (i % w)];
    return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
  };
}

const slubX = noise(1, 48, 2), slubY = noise(2, 2, 48), fuzz = noise(3, 2, 2), cloud = noise(4, 32, 32), fibre = noise(5, 8, 2);
const round = (p, size) => Math.sin(((p % size) + 0.5) / size * Math.PI); // cross-section of one thread

/** Threads crossing; `over` says whether the upright thread is on top at a crossing. */
const woven = (size, over) => (x, y) => {
  const i = Math.floor(x / size), j = Math.floor(y / size);
  return over(i, j) ? round(x, size) * 0.95 - 0.35 + slubY(x, y) * 0.35 : round(y, size) * 0.75 - 0.6 + slubX(x, y) * 0.35;
};
const WEAVES = {
  linen: woven(4, (i, j) => (i + j) % 2 === 0),
  twill: woven(4, (i, j) => (i + j) % 4 < 2),
  herringbone: woven(4, (i, j) => { const c = i % 16; return ((c < 8 ? c : 15 - c) + j) % 4 < 2; }),
  corduroy: (x, y) => round(x, 12) * 1.5 - 0.95 + slubY(x, y) * 0.22 + fuzz(x, y) * 0.18,
  knit: (x, y) => {
    const c = Math.abs((x % 16) - 7.5), v = Math.cos(((y + c * 1.15) / 12) * 2 * Math.PI);
    return v * 0.55 + round(c, 8) * 0.6 - 0.5 + fibre(x, y) * 0.22;
  },
  felt: (x, y) => fuzz(x, y) * 0.35 + fibre(x, y) * 0.4 + cloud(x, y) * 0.35,
};
const paper = (x, y) => fuzz(x, y) * 0.5 + fibre(x, y) * 0.3 + cloud(x, y) * 0.3;

function tile(height, light, shade) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
  for (let y = 0, p = 0; y < N; y++) for (let x = 0; x < N; x++, p += 4) {
    const h = Math.max(-1, Math.min(1, height(x, y))), up = h > 0;
    img.data[p] = up ? 255 : 30; img.data[p + 1] = up ? 246 : 20; img.data[p + 2] = up ? 228 : 12;
    img.data[p + 3] = Math.abs(h) * (up ? light : shade) * 255;
  }
  ctx.putImageData(img, 0, 0);
  return `url("${c.toDataURL()}")`;
}

export function weave() {
  const root = document.documentElement.style;
  for (const [name, h] of Object.entries(WEAVES)) root.setProperty(`--${name}`, tile(h, 0.2, 0.32));
  root.setProperty('--paper', tile(paper, 0.3, 0.07));
  root.setProperty('--paper-dark', tile(paper, 0.035, 0.22));
}
