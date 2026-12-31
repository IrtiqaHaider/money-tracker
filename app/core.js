// Pure money logic: no DOM, no storage. Amounts are whole minor units (e.g. paisa).
import { readLook } from './themes.js';
import { readCloud } from './cloud.js';

export const CATEGORIES = {
  out: ['Groceries', 'Eating out', 'Transport', 'Bills', 'Rent', 'Installments', 'Shopping', 'Health', 'Family', 'Education', 'Fun', 'Fees', 'Other'],
  in: ['Salary', 'Freelance', 'Business', 'Gift', 'Refund', 'Profit', 'Other'],
};
export const ACCOUNT_KINDS = ['Bank', 'Wallet', 'Cash', 'Card', 'Savings'];
export const COLORS = 8;
const MAX_MINOR = 1e13;

export const emptyState = () => ({ version: 1, currency: 'PKR', accounts: [], people: [], goals: [], ranked: true, quiet: [], buys: [], txs: [] });

/** "1,250.50" -> 125050. Returns null when it isn't a plain non-negative amount. */
export function parseAmount(text) {
  let s = String(text).replace(/\s/g, '');
  // Some iPhone regions type the decimal point as a comma.
  if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  s = s.replace(/,/g, '');
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || !(m[1] || m[2])) return null;
  const minor = Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return minor <= MAX_MINOR ? minor : null;
}

export const toInput = minor => (Math.abs(minor) / 100).toFixed(minor % 100 ? 2 : 0);

export function format(minor, currency) {
  const n = Math.abs(minor) / 100;
  const digits = minor % 100 ? 2 : 0;
  const s = n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${minor < 0 ? '−' : ''}${currency} ${s}`;
}

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number);
  return localDate(new Date(y, m - 1 + by, 1)).slice(0, 7);
}

/** Net effect of every transaction on one account, excluding its opening balance. */
export function movement(state, accountId) {
  let sum = 0;
  for (const t of state.txs) {
    if (t.account === accountId) sum += t.type === 'in' ? t.amount : -t.amount;
    if (t.type === 'transfer' && t.to === accountId) sum += t.amount;
  }
  return sum;
}
export const balance = (state, a) => a.opening + movement(state, a.id);
export const totalBalance = state =>
  state.accounts.filter(a => !a.archived).reduce((sum, a) => sum + balance(state, a), 0);

/**
 * What is unsettled with a person: positive = they owe you, negative = you owe them.
 * Only transactions marked `owed` count; the rest are just a record.
 */
export const personMovement = (state, id) =>
  state.txs.reduce((sum, t) => (t.owed && t.person === id ? sum + (t.type === 'out' ? t.amount : -t.amount) : sum), 0);
export const personBalance = (state, p) => p.opening + personMovement(state, p.id);

/** What money sent to a person was for, largest first. */
export function personCategories(state, id) {
  const map = new Map();
  for (const t of state.txs) if (t.person === id && t.type === 'out' && !t.owed) map.set(t.category, (map.get(t.category) || 0) + t.amount);
  return [...map].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

/** Everything sent to and received from a person, newest month first. */
export function personMonths(state, id) {
  const map = new Map();
  for (const t of state.txs) {
    if (t.person !== id) continue;
    const m = t.date.slice(0, 7), r = map.get(m) || { month: m, in: 0, out: 0 };
    r[t.type] += t.amount; map.set(m, r);
  }
  return [...map.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Own-account transfers and money to be settled with someone are neither income nor spending. */
export const counts = t => t.type !== 'transfer' && !t.owed;
export function monthTotals(state, month) {
  const r = { in: 0, out: 0 };
  for (const t of state.txs) if (counts(t) && t.date.startsWith(month)) r[t.type] += t.amount;
  return r;
}

export function byCategory(state, month, type) {
  const map = new Map();
  for (const t of state.txs) {
    if (counts(t) && t.type === type && t.date.startsWith(month)) map.set(t.category, (map.get(t.category) || 0) + t.amount);
  }
  return [...map].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export const newestFirst = txs => [...txs].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);

export const spentOn = (state, date) => state.txs.reduce((n, t) => (t.type === 'out' && counts(t) && t.date === date ? n + t.amount : n), 0);

const STARTERS = [['Breakfast', 'Eating out'], ['Meal', 'Eating out'], ['Chaye', 'Eating out'], ['inDrive', 'Transport']];
/** Shortcuts for everyday spending: a few starters, plus any note used 3 or more times in the last 60 days. Most used first. */
export function quickAdds(state, today) {
  const [y, m, d] = today.split('-').map(Number), since = localDate(new Date(y, m - 1, d - 60));
  const map = new Map(STARTERS.map(([label, category]) => [label.toLowerCase(), { label, category, starter: true, count: 0, amounts: [], account: null }]));
  for (const t of newestFirst(state.txs)) {
    const label = t.note.trim(), key = label.toLowerCase();
    if (t.type !== 'out' || !counts(t) || t.person || t.buy || !label || label.length > 18 || t.date < since || t.date > today) continue;
    const q = map.get(key) || { label, category: t.category, count: 0, amounts: [], account: null };
    if (!q.count) { q.category = t.category; q.account = t.account; }
    q.count++;
    if (q.amounts.length < 3 && !q.amounts.includes(t.amount)) q.amounts.push(t.amount);
    map.set(key, q);
  }
  return [...map.values()].filter(q => q.starter || q.count >= 3).sort((a, b) => b.count - a.count).slice(0, 6);
}

const IN_WORDS = /\b(credited|received|deposited|deposit|refund(?:ed)?|incoming|salary|cash ?back)\b/i;
const OUT_WORDS = /\b(debited|sent|paid|spent|purchase|withdrawn|withdrawal|withdrew|charged|payment|deducted|transferred)\b/i;
const CUR = '(?:PKR|Rs\\.?|INR|AED|SAR|USD|EUR|GBP|[$€£₹₨])';
const NUM = '(\\d[\\d,]*(?:\\.\\d{1,2})?)';

/** Best guess from a pasted bank alert. The user always reviews it before saving. */
export function parseMessage(text, accounts = [], people = []) {
  const re = new RegExp(`${CUR}\\s*${NUM}|${NUM}\\s*${CUR}(?![a-z])`, 'gi');
  let amount = null;
  for (const m of text.matchAll(re)) {
    const before = text.slice(Math.max(0, m.index - 28), m.index);
    if (/\b(bal(ance)?|available|avl|limit|fee|tax)\b[^\d.;]*$/i.test(before)) continue;
    amount = parseAmount(m[1] || m[2]);
    if (amount) break;
  }
  const inAt = text.search(IN_WORDS), outAt = text.search(OUT_WORDS);
  let type = null;
  if (inAt >= 0 || outAt >= 0) type = outAt < 0 || (inAt >= 0 && inAt < outAt) ? 'in' : 'out';
  const lower = text.toLowerCase();
  const hits = accounts.filter(a => !a.archived && a.last4 && new RegExp(`(?<!\\d)\\d*${a.last4}(?!\\d)`).test(text));
  const named = accounts.filter(a => !a.archived && lower.includes(a.name.toLowerCase()));
  const account = (hits.length === 1 ? hits[0] : named.length === 1 ? named[0] : null)?.id ?? null;
  const words = ` ${lower.replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const known = people.filter(p => words.includes(` ${p.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
  return { amount: amount || null, type, account, person: known.length === 1 ? known[0].id : null };
}

export function toCSV(state) {
  const who = id => state.people.find(p => p.id === id)?.name ?? '';
  const name = id => state.accounts.find(a => a.id === id)?.name ?? '';
  const cell = v => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets running notes as formulas
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Payments that didn't come from an account get their own type, so they don't add to money out.
  const others = state.buys.flatMap(b => (b.others || []).map(o => ({ ...o, type: 'outside', account: '', category: 'Installments', buy: b.id })));
  const rows = newestFirst([...state.txs, ...others]).map(t =>
    [t.date, t.type, (t.amount / 100).toFixed(2), state.currency, name(t.account), t.to ? name(t.to) : '', t.category || '', t.person ? who(t.person) : '', t.owed ? 'Yes' : '', t.note || '', state.buys.find(b => b.id === t.buy)?.name ?? ''].map(cell).join(','));
  return ['Date,Type,Amount,Currency,Account,To account,Category,Person,To be settled,Note,Installment for', ...rows].join('\r\n');
}

/** Checks a backup fully and returns a clean copy, or throws with a readable reason. */
export function readBackup(json) {
  let d;
  try { d = JSON.parse(json); } catch { throw new Error('That file is not a backup from this app.'); }
  const bad = () => { throw new Error('That backup is damaged or from another app.'); };
  const str = v => typeof v === 'string';
  if (!d || d.version !== 1 || !/^[A-Z]{3}$/.test(d.currency) || !Array.isArray(d.accounts) || !Array.isArray(d.txs)) bad();
  const ids = new Set();
  const accounts = d.accounts.map((a, i) => {
    if (!a || !str(a.id) || ids.has(a.id) || !str(a.name) || !ACCOUNT_KINDS.includes(a.kind) || !Number.isSafeInteger(a.opening)) bad();
    ids.add(a.id);
    return { id: a.id, name: a.name, kind: a.kind, last4: /^\d{4}$/.test(a.last4) ? a.last4 : '', opening: a.opening, archived: !!a.archived,
      color: Number.isInteger(a.color) && a.color >= 0 && a.color < COLORS ? a.color : i % COLORS };
  });
  const pids = new Set();
  if (d.people !== undefined && !Array.isArray(d.people)) bad();
  const people = (d.people || []).map(p => {
    if (!p || !str(p.id) || pids.has(p.id) || !str(p.name) || !Number.isSafeInteger(p.opening)) bad();
    pids.add(p.id);
    return { id: p.id, name: p.name, settles: !!p.settles, opening: p.opening, before: Number.isSafeInteger(p.before) && p.before > 0 ? p.before : 0 };
  });
  const gids = new Set();
  if (d.goals !== undefined && !Array.isArray(d.goals)) bad();
  const goals = (d.goals || []).map(g => {
    if (!g || !str(g.id) || gids.has(g.id) || !str(g.name) || !['emergency', 'car', 'other'].includes(g.kind) || !Number.isSafeInteger(g.target) || g.target <= 0
      || !ids.has(g.account) || !(g.date === '' || /^\d{4}-(0[1-9]|1[0-2])$/.test(g.date))) bad();
    gids.add(g.id);
    const calc = {};
    for (const k of ['per', 'months', 'price', 'deposit', 'years', 'rate']) if (Number.isFinite(g.calc?.[k]) && g.calc[k] >= 0) calc[k] = g.calc[k];
    return { id: g.id, name: g.name, kind: g.kind, target: g.target, date: g.date, account: g.account, calc };
  });
  // Before goals could be reordered, the emergency fund always came first. Keep it that way for older data.
  if (!d.ranked) goals.sort((a, b) => (b.kind === 'emergency') - (a.kind === 'emergency'));
  const bids = new Set();
  if (d.buys !== undefined && !Array.isArray(d.buys)) bad();
  const buys = (d.buys || []).map(b => {
    if (!b || !str(b.id) || bids.has(b.id) || !str(b.name) || !str(b.first) || !/^\d{4}-\d{2}-\d{2}$/.test(b.first) || localDate(new Date(`${b.first}T12:00`)) !== b.first
      || !Array.isArray(b.amounts) || !b.amounts.length || b.amounts.length > 360 || !b.amounts.every(n => Number.isSafeInteger(n) && n > 0)
      || !Number.isInteger(b.before) || b.before < 0 || b.before > b.amounts.length || (b.person && !pids.has(b.person))) bad();
    bids.add(b.id);
    if (b.others !== undefined && !Array.isArray(b.others)) bad();
    if (b.every !== undefined && !(b.every && Number.isInteger(b.every.n) && b.every.n >= 1 && b.every.n <= 60 && ['week', 'month', 'year'].includes(b.every.unit))) bad();
    const oids = new Set(), others = (b.others || []).map(o => {
      if (!o || !str(o.id) || oids.has(o.id) || !Number.isSafeInteger(o.amount) || o.amount <= 0 || !str(o.date) || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) bad();
      oids.add(o.id);
      return { id: o.id, amount: o.amount, date: o.date, note: str(o.note) ? o.note : '', created: Number(o.created) || 0 };
    });
    return { id: b.id, name: b.name, first: b.first, amounts: [...b.amounts], before: b.before, down: Number.isSafeInteger(b.down) && b.down > 0 ? b.down : 0, ...(b.person ? { person: b.person } : {}), ...(b.every ? { every: { n: b.every.n, unit: b.every.unit } } : {}), ...(others.length ? { others } : {}) };
  });
  const usual = d.plan && [d.plan.in, d.plan.out].every(n => Number.isSafeInteger(n) && n >= 0) ? { plan: { in: d.plan.in, out: d.plan.out } } : {};
  const txIds = new Set();
  const txs = d.txs.map(t => {
    if (!t || !str(t.id) || txIds.has(t.id) || !['in', 'out', 'transfer'].includes(t.type) || !Number.isSafeInteger(t.amount) || t.amount <= 0
      || !(ids.has(t.account) || (t.account === '' && t.person)) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) bad();
    if (t.type === 'transfer' && (!ids.has(t.to) || t.to === t.account)) bad();
    if (t.person ? !pids.has(t.person) || t.type === 'transfer' : t.owed) bad();
    txIds.add(t.id);
    const base = { id: t.id, type: t.type, amount: t.amount, account: t.account, date: t.date, note: str(t.note) ? t.note : '', created: Number(t.created) || 0 };
    if (t.type === 'transfer') return { ...base, to: t.to };
    if (t.person) base.person = t.person;
    if (t.type === 'out' && bids.has(t.buy)) base.buy = t.buy;
    return t.owed ? { ...base, owed: true } : { ...base, category: str(t.category) ? t.category : 'Other' };
  });
  return { version: 1, currency: d.currency, accounts, people, goals, ranked: true, quiet: (Array.isArray(d.quiet) ? d.quiet : []).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)), ...(d.look ? { look: readLook(d.look) } : {}), ...readCloud(d.cloud), ...usual, buys, txs };
}
