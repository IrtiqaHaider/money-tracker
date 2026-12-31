// Colour themes. Each is a main cloth colour plus a paper tint; the rest is worked out from those two.
// test/themes.test.mjs checks that every combination stays readable.
export function hsl(h, s, l) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const theme = (label, main, glow, [h, s]) => ({
  label, main,
  light: { bg: hsl(h, s, 89), card: hsl(h, s, 97), ink: hsl(h, 16, 16), soft: hsl(h, 11, 35), line: hsl(h, s * 0.8, 82), fill: hsl(h, s * 0.8, 84), accent: main, 'on-accent': '#fffaf0' },
  dark: { bg: hsl(h, 12, 10), card: hsl(h, 11, 15), ink: hsl(h, 26, 93), soft: hsl(h, 12, 67), line: hsl(h, 10, 21), fill: hsl(h, 11, 20), accent: hsl(...glow), 'on-accent': hsl(glow[0], 22, 14) },
});
export const THEMES = {
  moss: { label: 'Moss', main: '#4a5d43',
    light: { bg: '#ece6db', card: '#fbf8f2', ink: '#302a23', soft: '#675e53', line: '#ddd3c3', fill: '#e3dacb', accent: '#4a5d43', 'on-accent': '#fffaf0' },
    dark: { bg: '#1c1815', card: '#292420', ink: '#f4ede2', soft: '#b5aa9c', line: '#3b342e', fill: '#38312b', accent: '#b9c9a6', 'on-accent': '#23291e' } },
  indigo: theme('Indigo', '#3f5478', [216, 42, 77], [214, 26]),
  rose: theme('Rose', '#82434f', [347, 42, 79], [10, 40]),
  sea: theme('Sea', '#3a6265', [184, 28, 72], [178, 20]),
  lavender: theme('Lavender', '#5f5080', [258, 40, 80], [262, 26]),
  honey: theme('Honey', '#76591f', [42, 56, 71], [44, 50]),
  walnut: theme('Walnut', '#6b4b38', [24, 42, 75], [28, 30]),
  charcoal: theme('Charcoal', '#4a4846', [36, 12, 78], [40, 5]),
};
export const FABRICS = ['herringbone', 'knit', 'linen', 'corduroy', 'twill', 'felt'];
export const DEFAULT_LOOK = { theme: 'moss', fabric: 'herringbone', mode: 'auto' };

/** Fills in anything missing or unknown, so old or edited backups still open. */
export const readLook = l => ({
  theme: Object.hasOwn(THEMES, l?.theme ?? '') ? l.theme : DEFAULT_LOOK.theme,
  fabric: FABRICS.includes(l?.fabric) ? l.fabric : DEFAULT_LOOK.fabric,
  mode: ['auto', 'light', 'dark'].includes(l?.mode) ? l.mode : DEFAULT_LOOK.mode,
});
/** A different theme and fabric from the current ones; light or dark is left alone. */
export function surprise(look, random = Math.random) {
  const other = (list, now) => { const rest = list.filter(x => x !== now); return rest[Math.floor(random() * rest.length)]; };
  return { ...look, theme: other(Object.keys(THEMES), look.theme), fabric: other(FABRICS, look.fabric) };
}
