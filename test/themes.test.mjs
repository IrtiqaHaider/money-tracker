import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEMES, FABRICS, DEFAULT_LOOK, readLook, surprise } from '../app/themes.js';
import { emptyState, readBackup } from '../app/core.js';
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const css = readFileSync(new URL('../app/app.css', import.meta.url), 'utf8');
const [light, dark] = [...css.matchAll(/--in:(#\w+);--out:(#\w+);--danger:(#\w+)/g)].map(m => ({ in: m[1], out: m[2], danger: m[3] }));

test('every theme is readable in light and dark', () => {
  const problems = [];
  for (const [name, t] of Object.entries(THEMES)) for (const mode of ['light', 'dark']) {
    const c = t[mode], m = mode === 'light' ? light : dark;
    const need = (what, a, b, min) => { const r = ratio(a, b); if (r < min) problems.push(`${name} ${mode}: ${what} ${r.toFixed(2)} < ${min}`); };
    for (const s of ['bg', 'card', 'fill']) { need('ink on ' + s, c.ink, c[s], 7); need('soft on ' + s, c.soft, c[s], 4.5); need('accent on ' + s, c.accent, c[s], 4.5); }
    need('button text', c['on-accent'], c.accent, 4.5); need('text on cloth', '#fffaf0', t.main, 5);
    need('income bar', m.in, c.card, 3); need('spending bar', m.out, c.card, 3); need('error text', m.danger, c.bg, 4.5);
  }
  assert.deepEqual(problems, []);
});
test('surprise always changes theme and fabric, never the mode', () => {
  for (const r of [0, 0.5, 0.999]) { const l = { theme: 'rose', fabric: 'knit', mode: 'dark' }, n = surprise(l, () => r); assert.notEqual(n.theme, 'rose'); assert.notEqual(n.fabric, 'knit'); assert.equal(n.mode, 'dark'); assert.deepEqual(readLook(n), n); }
});
test('look is kept in backups, and unknown values fall back', () => {
  const s = { ...emptyState(), look: { theme: 'sea', fabric: FABRICS[2], mode: 'dark' } };
  assert.deepEqual(readBackup(JSON.stringify(s)), s);
  assert.deepEqual(readLook({ theme: 'toString', fabric: '"><b>', mode: 1 }), DEFAULT_LOOK); assert.deepEqual(readLook(undefined), DEFAULT_LOOK);
});
