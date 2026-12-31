import * as core from './core.js';
import { weave } from './cloth.js';
import * as plan from './plan.js';
import * as B from './buys.js';
import * as V from './vault.js';
import { cloudUrl, send } from './cloud.js';
import { insights, missedDay, LEARN_DAYS } from './insights.js';
import { THEMES, FABRICS, readLook, surprise } from './themes.js';

const KEY = 'pocket.v1';
const $ = s => document.querySelector(s);
const view = $('#view'), sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', plus: 'M12 5v14M5 12h14',
  accounts: 'M4 7h15a1 1 0 011 1v10a1 1 0 01-1 1H5a1 1 0 01-1-1zm0 0l11-3v3M16 13h.01',
  people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 2.5-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 010 6M18 14.500c2 .8 3 2.700 3 5.500',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  up: 'M12 19V5M6 11l6-6 6 6',
  eye: 'M3 12c2.500-4.500 5.500-6.500 9-6.500s6.500 2 9 6.500c-2.500 4.500-5.500 6.500-9 6.500S5.500 16.500 3 12zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  eyeOff: 'M3 12c2.500-4.500 5.500-6.500 9-6.500s6.500 2 9 6.500c-2.500 4.500-5.500 6.500-9 6.500S5.500 16.500 3 12zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM5 4l14 16',
  flip: 'M4 12a8 8 0 0114-5.300L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.300L4 15M4 20v-5h5',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  in: 'M17 7L7 17M7 9v8h8', out: 'M7 17L17 7M9 7h8v8', transfer: 'M4 8h15l-3-3M20 16H5l3 3', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`;

const CATS = {
  Groceries: ['#5b7a3c', 'M4 9h16l-1.500 10h-13zM8 9l3-5M16 9l-3-5'], 'Eating out': ['#b0603a', 'M7 3v18M4.500 3v4a2.500 2.500 0 005 0V3M17 21V3c-2.500 1-4 4-4 9h4'],
  Transport: ['#4a6f9c', 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v3M17 16v3'], Bills: ['#96731f', 'M13 3L5 14h6l-1 7 8-11h-6z'],
  Rent: ['#7b5f94', PATHS.home], Installments: ['#3f7a7d', 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4'],
  Shopping: ['#a3557a', 'M6 8h12l1 12H5zM9 8V7a3 3 0 016 0v1'], Health: ['#b04e4e', 'M12 20s-8-5-8-11a4.500 4.500 0 018-2.500A4.500 4.500 0 0120 9c0 6-8 11-8 11z'],
  Family: ['#94603f', PATHS.people], Education: ['#56699c', 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14'],
  Fun: ['#a86c2e', 'M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z'], Fees: ['#6b675f', 'M6 18L18 6M7.500 9a1.500 1.500 0 100-3 1.500 1.500 0 000 3zM16.500 18a1.500 1.500 0 100-3 1.500 1.500 0 000 3z'],
  Salary: ['#4a7455', 'M4 8h16v11H4zM9 8V5h6v3M4 13h16'], Freelance: ['#4a6f9c', 'M6 5h12v10H6zM3 19h18'], Business: ['#7b5f94', 'M5 20v-9M12 20V4M19 20v-6'],
  Gift: ['#a3557a', 'M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9c-5 0-5-5-2-5 2 0 2 5 2 5zM12 9c5 0 5-5 2-5-2 0-2 5-2 5z'],
  Refund: ['#3f7a7d', 'M9 6l-4 4 4 4M5 10h9a5 5 0 010 10h-3'], Profit: ['#5b7a3c', 'M4 17l5-5 4 3 7-8M15 7h5v5'], Other: ['#6b675f', 'M4 4h8l8 8-8 8-8-8zM8 8h.01'],
};
const catOf = c => (Object.hasOwn(CATS, c) ? CATS[c] : CATS.Other);
const catIcon = c => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${catOf(c)[1]}"/></svg>`;
const catBadge = c => `<span class="badge tint" style="--t:${catOf(c)[0]}">${catIcon(c)}</span>`;
// Each account colour is its own cloth.
const COLORS = [['Indigo linen', '#45597a', 'linen'], ['Plum knit', '#6d4a60', 'knit'], ['Teal corduroy', '#3f6467', 'corduroy'], ['Brick herringbone', '#8f4d3e', 'herringbone'],
  ['Ochre twill', '#7a5f2c', 'twill'], ['Sage knit', '#566848', 'knit'], ['Rose linen', '#8a4a58', 'linen'], ['Charcoal felt', '#4d4a48', 'felt']];
const cloth = i => { const [, c, t] = COLORS[Math.max(0, i) % COLORS.length]; return `--c:${c};--w:var(--${t})`; };

if (window.top !== window.self) { document.body.textContent = 'Open Pocket directly, not inside another page.'; throw new Error('framed'); }

const VERSION = 25; // keep in step with CACHE in sw.js
const VAULT_KEY = 'pocket.vault', LOOK_KEY = 'pocket.look', TRIES_KEY = 'pocket.tries', HIDE_KEY = 'pocket.hide';
let state = core.emptyState(), broken = null;
let vault = null, vkey = null; // the encrypted copy, and its key while unlocked
const locked = () => !!vault && !vkey;
const stored = (k, otherwise) => { try { return JSON.parse(localStorage.getItem(k)) ?? otherwise; } catch { return otherwise; } };

/** Every change to the encrypted copy goes through one queue, so saves can never overtake each other. */
let saving = Promise.resolve();
function updateVault(change) {
  const job = saving.then(async () => { const next = await change(vault); localStorage.setItem(VAULT_KEY, JSON.stringify(next)); vault = next; });
  saving = job.catch(() => {});
  return job;
}
function load() {
  const sealed = localStorage.getItem(VAULT_KEY);
  if (sealed) { try { vault = V.parseVault(sealed); } catch { broken = sealed; } return; }
  const raw = localStorage.getItem(KEY);
  if (!raw) return;
  try { state = core.readBackup(raw); } catch { broken = raw; }
}
/** Applies a change only if it was really written to storage. */
function commit(next) {
  if (locked()) return false;
  if (vault) {
    const key = vkey, text = JSON.stringify(next);
    updateVault(v => V.saveData(v, key, text)).catch(() => toast('Could not save: storage is full or blocked'));
    state = next; markBackup({ ...backupInfo(), dirty: true }); render(); syncSoon(); return true;
  }
  try { localStorage.setItem(KEY, JSON.stringify(next)); }
  catch { toast('Could not save: storage is full or blocked'); return false; }
  state = next; markBackup({ ...backupInfo(), dirty: true }); render(); return true;
}
const BACKUP_KEY = 'pocket.backup';
function backupInfo() { try { return JSON.parse(localStorage.getItem(BACKUP_KEY)) || {}; } catch { return {}; } }
function markBackup(info) { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(info)); } catch { /* only affects the reminder */ } }
function backupDue() {
  const { at, dirty } = backupInfo();
  return dirty && (at ? Date.now() - at > 7 * 864e5 : state.txs.length >= 5);
}

const darkSetting = matchMedia('(prefers-color-scheme: dark)');
const look = () => readLook(locked() ? stored(LOOK_KEY, null) : state.look); // only the theme is kept readable, for the lock screen
function applyLook() {
  const { theme, fabric, mode } = look(), dark = mode === 'dark' || (mode === 'auto' && darkSetting.matches), root = document.documentElement;
  if (!locked()) try { localStorage.setItem(LOOK_KEY, JSON.stringify(look())); } catch { /* cosmetic */ }
  const colours = THEMES[theme][dark ? 'dark' : 'light'];
  root.toggleAttribute('data-dark', dark); root.setAttribute('data-ready', '');
  for (const [k, v] of Object.entries(colours)) root.style.setProperty(`--${k}`, v);
  root.style.setProperty('--main', THEMES[theme].main); root.style.setProperty('--fabric', `var(--${fabric})`);
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = colours.bg; });
}
function setLook(change) {
  const backup = backupInfo();
  if (commit({ ...state, look: { ...look(), ...change } })) markBackup(backup); // a new look isn't worth a backup reminder
}
darkSetting.addEventListener('change', applyLook);

let tab = 'home', month = core.localDate().slice(0, 7), query = '', filter = '', personId = '', buyId = '';
// Hiding covers every page. Sheets still show amounts, because you opened that one thing to read or change it.
let veil = false;
const hidden = () => localStorage.getItem(HIDE_KEY) === '1';
const veiled = draw => { veil = hidden(); try { return draw(); } finally { veil = false; } };
const money = n => esc(veil ? `${state.currency} ••••` : core.format(n, state.currency));
const hideButton = () => `<button class="icon" data-act="hide" aria-label="${hidden() ? 'Show' : 'Hide'} amounts">${icon(hidden() ? 'eyeOff' : 'eye')}</button>`;
const accountName = id => id === '' ? 'Outside my accounts' : state.accounts.find(a => a.id === id)?.name ?? 'Unknown';
const person = id => state.people.find(p => p.id === id);
const personName = id => person(id)?.name ?? 'Unknown';
const buyOf = id => state.buys.find(b => b.id === id);
const active = () => state.accounts.filter(a => !a.archived);
const monthName = (m, opt = { month: 'long', year: 'numeric' }) => new Date(`${m}-01T12:00`).toLocaleDateString('en-GB', opt);
const lastMonth = () => state.txs.reduce((m, t) => (t.date.slice(0, 7) > m ? t.date.slice(0, 7) : m), core.localDate().slice(0, 7));

let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }

const monthBar = () => `<div class="month"><button class="icon" data-act="month" data-by="-1" aria-label="Previous month">${icon('left')}</button><strong>${monthName(month)}</strong><button class="icon" data-act="month" data-by="1" aria-label="Next month" ${month >= lastMonth() ? 'disabled' : ''}>${icon('right')}</button></div>`;
const txRow = t => {
  const title = t.type === 'transfer' ? 'Transfer' : t.owed ? `${t.type === 'in' ? 'From' : 'For'} ${personName(t.person)}` : t.category;
  const where = t.type === 'transfer' ? `${accountName(t.account)} → ${accountName(t.to)}` : t.account ? accountName(t.account) : 'Outside';
  const extra = [t.buy && buyOf(t.buy)?.name, t.person && !t.owed && personName(t.person), t.note].filter(Boolean).map(x => ` · ${esc(x)}`).join('');
  const sign = { in: '+', out: '−', transfer: '' }[t.type];
  const badge = t.type === 'transfer' ? `<span class="badge">${icon('transfer')}</span>` : t.owed ? face(person(t.person)) : catBadge(t.category);
  return `<button class="row" data-act="edit-tx" data-id="${esc(t.id)}">${badge}<div><span>${esc(title)}</span><span class="soft small">${esc(where)}${extra}</span></div><span class="num ${t.type === 'in' ? 'plus' : ''}">${sign}${money(t.amount)}</span></button>`;
};
const face = p => `<span class="badge face" style="${cloth(state.people.indexOf(p))}" aria-hidden="true">${esc([...(p?.name || '?')][0].toUpperCase())}</span>`;
const wallet = (a, act) => `<button class="wallet note" style="${cloth(a.color)}" data-act="${act}" data-id="${esc(a.id)}"><div><span class="name">${esc(a.name)}</span><span class="small">${esc(a.kind)}${a.last4 ? ` · ${esc(a.last4)}` : ''}</span></div><strong>${money(core.balance(state, a))}</strong></button>`;
const GOALS = { emergency: ['Emergency fund', '#4a7455', PATHS.shield], car: ['Car', CATS.Transport[0], CATS.Transport[1]], other: ['Savings goal', CATS.Fun[0], CATS.Fun[1]] };
const goalBadge = g => `<span class="badge tint" style="--t:${GOALS[g.kind][1]}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${GOALS[g.kind][2]}"/></svg></span>`;
const goalRow = ({ goal: g, have }, note = '') => `<button class="cat goal" data-act="edit-goal" data-id="${esc(g.id)}">${goalBadge(g)}<div><div><span>${esc(g.name)}</span><span class="num">${Math.floor((have / g.target) * 100)}%</span></div><div class="meter save"><i style="width:${(have / g.target) * 100}%"></i></div><span class="soft small">${money(have)} of ${money(g.target)}${note}</span></div></button>`;
const savingsAccounts = () => active().filter(a => a.kind === 'Savings');
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const welcome = () => `<section class="note empty"><h2>Start with your accounts</h2><p>Add each bank account, wallet and your cash, with what's in it today.</p><button class="btn" data-act="new-account">Add an account</button></section>`;

function home() {
  const top = `<div class="head"><h1>${greeting()}</h1><button class="icon" data-act="tab" data-tab="more" aria-label="Settings: look, backup and more">${icon('gear')}</button></div>`;
  if (!state.accounts.length) return `${top}${welcome()}`;
  const now = core.monthTotals(state, month), net = now.in - now.out;
  const months = [-5, -4, -3, -2, -1, 0].map(n => core.shiftMonth(month, n)).map(m => ({ m, ...core.monthTotals(state, m) }));
  const max = Math.max(1, ...months.flatMap(x => [x.in, x.out]));
  const bar = (n, c) => (n ? `<i class="${c}" style="height:${Math.max(2, (n / max) * 100)}%"></i>` : '<i></i>');
  const cats = core.byCategory(state, month, 'out');
  const recent = core.newestFirst(state.txs.filter(t => t.date.startsWith(month))).slice(0, 5);
  const open = state.people.map(p => ({ p, bal: core.personBalance(state, p) })).filter(x => x.bal);
  const sp = plan.split(state), hasSavings = savingsAccounts().length > 0, advice = state.goals.length ? plan.advise(state, core.localDate()) : null;
  return `${top}${updateCard()}${dueCards()}${missedCard()}${vault ? '' : '<section class="card nudge"><div><strong>Protect your data</strong><span class="soft small">Lock Pocket with Face ID and a password.</span></div><button class="btn alt" data-act="lock-setup">Turn on</button></section>'}${backupDue() ? '<section class="card nudge"><div><strong>Time for a backup</strong><span class="soft small">Recent changes are only on this phone.</span></div><button class="btn alt" data-act="backup">Back up</button></section>' : ''}
  ${mainCard(sp, hasSavings)}
  <div class="wallets">${active().map(a => wallet(a, 'see-account')).join('')}</div>
  <section class="card quick"><div class="head"><h2>Quick add</h2><span class="soft small">Today ${money(core.spentOn(state, core.localDate()))}</span></div><div class="chips">${core.quickAdds(state, core.localDate()).map((q, i) => `<button data-act="quick" data-v="${i}" style="--t:${catOf(q.category)[0]}">${catIcon(q.category)}${esc(q.label)}</button>`).join('')}</div></section>
  <section class="card">${monthBar()}<div class="pair"><div><span class="soft small"><i class="key in"></i>Came in</span><b>${money(now.in)}</b></div><div><span class="soft small"><i class="key out"></i>Went out</span><b>${money(now.out)}</b></div></div>
    <div class="net"><span>${net < 0 ? 'Overspent by' : 'Left over'}</span><strong>${money(Math.abs(net))}</strong></div>${now.in ? `<div class="meter"><i style="width:${Math.min(100, (now.out / now.in) * 100)}%"></i></div><span class="soft small">You spent ${Math.round((now.out / now.in) * 100)}% of what came in</span>` : ''}${hasSavings ? `<div class="net"><span>Moved to savings</span><strong>${money(plan.savedIn(state, month))}</strong></div>` : ''}</section>
  ${advice ? `<section class="card"><div class="head"><h2>Saving for</h2><button class="link" data-act="tab" data-tab="goals">See plan</button></div>${advice.goals.map(g => goalRow({ goal: g.goal, have: g.now })).join('')}${advice.moves.length ? `<p class="soft small">Suggested this month: move ${money(advice.moves.reduce((n, m) => n + m.amount, 0))} to savings.</p>` : ''}</section>` : '<section class="card nudge"><div><strong>Save for something</strong><span class="soft small">An emergency fund, a car, or anything else.</span></div><button class="btn alt" data-act="tab" data-tab="goals">Plan it</button></section>'}
  ${buysCard()}
  ${insightCard()}
  ${open.length ? `<section class="card"><h2>To settle</h2>${open.map(x => personRow(x.p)).join('')}</section>` : ''}
  ${months.some(x => x.in || x.out) ? `<section class="card"><div class="head"><h2>Six months</h2><div class="legend small soft"><span><i class="key in"></i>In</span><span><i class="key out"></i>Out</span></div></div>
    <span class="soft small">${money(max)}</span>
    <div class="chart">${months.map(x => `<button data-act="pick-month" data-month="${x.m}" aria-pressed="${x.m === month}" title="In ${money(x.in)}, out ${money(x.out)}" aria-label="${monthName(x.m)}: in ${money(x.in)}, out ${money(x.out)}"><div class="plot">${bar(x.in, 'in')}${bar(x.out, 'out')}</div><span>${monthName(x.m, { month: 'short' })}</span></button>`).join('')}</div>
    <details><summary>Show as numbers</summary><table><tr><th>Month</th><th>In</th><th>Out</th></tr>${months.map(x => `<tr><th>${monthName(x.m, { month: 'short', year: '2-digit' })}</th><td class="num">${money(x.in)}</td><td class="num">${money(x.out)}</td></tr>`).join('')}</table></details></section>` : ''}
  ${cats.length ? `<section class="card"><h2>Where it went</h2>${cats.map(c => `<div class="cat">${catBadge(c.category)}<div><div><span>${esc(c.category)}</span><span class="num">${money(c.amount)}</span></div><i style="width:${(c.amount / cats[0].amount) * 100}%"></i></div></div>`).join('')}</section>` : ''}
  <section class="card"><div class="head"><h2>Latest</h2>${recent.length ? '<button class="link" data-act="tab" data-tab="activity">See all</button>' : ''}</div>${recent.map(txRow).join('') || `<p class="soft">Nothing recorded in ${monthName(month)}. Tap + to add something.</p>`}</section>`;
}

/** The main card: one number on the front, how it adds up on the back. */
let flipped = false;
function mainCard(sp, hasSavings) {
  const more = hasSavings || sp.owed, label = more ? 'Available to spend' : `Total across ${active().length} account${active().length === 1 ? '' : 's'} today`;
  const front = `<div class="head"><span>${label}</span>${hideButton()}</div><b${hidden() ? ' data-act="hide"' : ''}>${money(sp.free)}</b>`;
  if (!more) return `<section class="hero note">${front}</section>`;
  const line = (name, amount, sum) => `<div class="line${sum ? ' sum' : ''}"><span>${name}</span><strong>${amount}</strong></div>`;
  return `<section class="flip ${flipped ? 'on' : ''}" data-act="flip"><div class="turn">
    <div class="hero note side" ${flipped ? 'inert' : ''}>${front}<button class="turner" data-act="flip">${icon('flip')}See details</button></div>
    <div class="hero note side back" ${flipped ? '' : 'inert'}><div class="head"><span>How it adds up</span><button class="turner" data-act="flip">${icon('flip')}Back</button></div>
      ${line(hasSavings ? 'In everyday accounts' : 'In your accounts', money(sp.spend))}${sp.owed ? line('You owe others', `−${money(sp.owed)}`) : ''}${sp.owed ? line('Available to spend', money(sp.free), true) : ''}${hasSavings ? line('Saved', `+${money(sp.saved)}`) + line('All yours', money(sp.free + sp.saved), true) : ''}</div>
  </div></section>`;
}
function flipCard(b) {
  const card = b.closest('.flip'), keys = b.matches(':focus-visible');
  flipped = !flipped; card.classList.toggle('on', flipped);
  card.querySelectorAll('.side').forEach((s, i) => { s.inert = (i === 1) !== flipped; });
  if (keys) setTimeout(() => card.querySelector('.side:not([inert]) .turner')?.focus(), 350); // once that side is visible
}
const dayName = d => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
function missedCard() {
  const today = core.localDate(), d = missedDay(state, today, new Date().getHours());
  if (!d) return '';
  return `<section class="card missed"><strong>${d === today ? 'Nothing recorded today yet' : `Nothing recorded on ${dayName(d)}`}</strong><div class="two"><button class="btn" data-act="add-day" data-v="${d}">Add spending</button><button class="btn alt" data-act="quiet" data-v="${d}">I spent nothing</button></div></section>`;
}
const INSIGHTS = {
  more: i => `<strong>${esc(i.category)}</strong> is ${money(i.now)} in the last 7 days. A usual week is ${money(i.usual)}. Getting back to usual saves ${money(i.diff)} a week.`,
  less: i => `<strong>${esc(i.category)}</strong> is down to ${money(i.now)} in the last 7 days, from a usual ${money(i.usual)}. Nicely done.`,
  single: i => `<strong>${esc(i.label)}</strong> on ${dayName(i.date)} cost ${money(i.amount)}. It's usually about ${money(i.usual)}.`,
  adds: i => `<strong>${esc(i.label)}</strong> adds up: ${i.count} times in 30 days, ${money(i.amount)} in total.`,
  weekday: i => `<strong>${['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][i.day]}</strong> are your most expensive day, about ${money(i.amount)} against ${money(i.rest)} on other days.`,
};
function insightCard() {
  if (!state.txs.length) return '';
  const r = insights(state, core.localDate());
  if (!r.ready) return `<section class="card"><h2>Spending insights</h2><div class="meter save"><i style="width:${Math.min(100, (r.days / LEARN_DAYS) * 100)}%"></i></div><p class="soft small">Learning your habits: ${Math.min(r.days, LEARN_DAYS)} of ${LEARN_DAYS} days recorded.</p></section>`;
  return `<section class="card tips"><h2>Spending insights</h2>${r.items.map(i => `<p>${INSIGHTS[i.type](i)}</p>`).join('') || '<p>Nothing unusual lately. Your spending looks steady.</p>'}</section>`;
}
function activityList() {
  const q = query.trim().toLowerCase();
  const txs = core.newestFirst(state.txs.filter(t => t.date.startsWith(month) && (!filter || t.account === filter || t.to === filter)
    && (!q || [t.type === 'transfer' ? 'transfer' : t.category, t.note, t.buy && buyOf(t.buy)?.name, t.person && personName(t.person), accountName(t.account), t.to && accountName(t.to), core.toInput(t.amount)].join(' ').toLowerCase().includes(q))));
  if (!txs.length) return `<p class="soft">${q || filter ? 'No matches this month.' : `Nothing recorded in ${monthName(month)}.`}</p>`;
  let day = '';
  const spent = txs.reduce((n, t) => (t.type === 'out' ? n + t.amount : n), 0);
  const sum = q ? `<div class="found"><span>${txs.length} found</span><strong>${money(spent)} out</strong></div>` : '';
  return sum + txs.map(t => {
    const head = t.date !== day ? `<div class="day">${new Date(`${t.date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</div>` : '';
    day = t.date; return head + txRow(t);
  }).join('');
}
const activity = () => `<h1>Activity</h1>${monthBar()}<div class="filters"><input class="search" id="q" type="search" placeholder="Search this month" aria-label="Search this month" value="${esc(query)}"><label class="f">Account<select id="filter"><option value="">All accounts</option>${state.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === filter ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label></div><section class="card" id="list">${activityList()}</section>`;

function accounts() {
  const row = a => `<button class="row" data-act="edit-account" data-id="${esc(a.id)}"><span class="badge">${icon('accounts')}</span><div><span>${esc(a.name)}</span><span class="soft small">${esc(a.kind)}${a.last4 ? ` · ${esc(a.last4)}` : ''}</span></div><span class="num">${money(core.balance(state, a))}</span></button>`;
  const old = state.accounts.filter(a => a.archived);
  return `<h1>Accounts</h1>${state.accounts.length ? `<section class="card head"><span>Total</span><strong>${money(core.totalBalance(state))}</strong></section><div class="stack">${active().map(a => wallet(a, 'edit-account')).join('') || '<p class="soft">No active accounts.</p>'}</div><button class="btn" data-act="new-account">Add an account</button>` : welcome()}
  ${old.length ? `<br><section class="card"><h2>Archived</h2><p class="soft small">Not counted in your total.</p>${old.map(row).join('')}</section>` : ''}`;
}
const when = m => monthName(m, { month: 'short', year: 'numeric' });
const TIPS = {
  nospare: t => (t.amount ? `You usually spend ${money(t.amount)} more than comes in each month, so there's nothing safe to save yet. Bringing spending below income comes first.` : 'You usually spend everything that comes in, so there is nothing safe to save yet.'),
  late: t => `<strong>${esc(t.goal.name)}</strong> would need ${money(t.need)} a month to be ready by ${when(t.goal.date)}. ${t.eta ? `At a comfortable pace it's ready in ${when(t.eta)}.` : 'That is out of reach at your current pace.'}`,
  limited: t => `I kept the suggestion small. You have ${money(t.amount)} free right now, after setting aside what you owe other people.`,
  trim: t => `${esc(t.category)} is usually about ${money(t.amount)} a month. Cutting it by a fifth would free up ${money(t.frees)}.`,
  high: t => `${esc(t.category)} is ${money(t.amount)} above your usual month.`,
};
function goalsPage() {
  const a = plan.advise(state, core.localDate()), u = a.usual, open = a.goals.some(g => g.nowLeft);
  const card = (label, big, rest) => `<section class="hero note"><span>${label}</span>${big ? `<b>${big}</b>` : ''}${rest}</section>`;
  const lead = !a.goals.length ? card('An emergency fund is the best place to start. It covers you if income stops or something breaks.', '', '<button class="btn" data-act="new-goal" data-v="emergency">Set up an emergency fund</button>')
    : !u ? card('Tell me roughly what comes in and goes out each month, and I can suggest how much to save.', '', '<button class="btn" data-act="estimate">Add my usual month</button>')
    : a.moves.length ? a.moves.map(m => card('This month, move', money(m.amount), `<span>to ${esc(accountName(m.account))}</span><button class="btn" data-act="move" data-id="${esc(m.account)}" data-v="${m.amount}">Record this transfer</button>`)).join('')
    : !open ? card('Every goal is reached. Well done.', '', '')
    : a.safe && !a.limited ? card("You've saved this month's amount. Nothing more to do.", '', '') : card('Nothing to move right now.', '', '<span class="small">See why below.</span>');
  const note = g => (!g.nowLeft ? ' · Reached' : g.eta ? ` · Ready around ${when(g.eta)}` : '');
  return `<div class="head"><button class="link" data-act="tab" data-tab="home">‹ Home</button></div><h1>Savings plan</h1>${lead}
  ${a.goals.length ? `<section class="card"><h2>Goals</h2>${a.goals.length > 1 ? '<p class="soft small">Filled from the top down. Tap an arrow to move a goal up.</p>' : ''}${a.goals.map((g, i) => `<div class="ranked">${goalRow({ goal: g.goal, have: g.now }, note(g))}${i ? `<button class="icon" data-act="raise-goal" data-id="${esc(g.goal.id)}" aria-label="Move ${esc(g.goal.name)} up">${icon('up')}</button>` : ''}</div>`).join('')}</section>` : ''}
  ${a.tips.length ? `<section class="card tips"><h2>Worth knowing</h2>${a.tips.map(t => `<p>${TIPS[t.type](t)}</p>`).join('')}</section>` : ''}
  <button class="btn ${a.goals.length ? '' : 'alt'}" data-act="new-goal" data-v="${state.goals.some(g => g.kind === 'emergency') ? 'car' : 'other'}">Add a goal</button><br>
  ${u ? `<section class="card"><div class="head"><h2>How this is worked out</h2>${u.months ? '' : '<button class="link" data-act="estimate">Change</button>'}</div><p class="soft small">${u.months ? `Average of your last ${u.months === 1 ? 'full month' : `${u.months} full months`}.` : 'Your own estimate, until you have recorded one full month.'}</p>
    <table><tr><th>Usually comes in</th><td class="num">${money(u.in)}</td></tr><tr><th>Usually goes out</th><td class="num">${money(u.out)}</td></tr><tr><th>Usually left</th><td class="num">${money(a.spare)}</td></tr><tr><th>Comfortable to save</th><td class="num">${money(a.safe)}</td></tr></table>
    <p class="soft small">A fifth of what's left is kept back for surprises. Goals are filled in the order you set.</p></section>` : ''}`;
}
const owes = n => (n ? (n < 0 ? 'You owe' : 'Owes you') : 'Settled');
function personRow(p) {
  const bal = core.personBalance(state, p);
  const sent = core.personMonths(state, p.id).reduce((n, m) => n + m.out, p.before);
  const plain = !bal && !p.settles;
  return `<button class="row" data-act="person" data-id="${esc(p.id)}">${face(p)}<div><span>${esc(p.name)}</span><span class="soft small">${plain ? 'Sent in total' : owes(bal)}</span></div><span class="num">${plain ? money(sent) : bal ? money(Math.abs(bal)) : ''}</span></button>`;
}
const people = () => `<h1>People</h1>${state.people.length ? `<section class="card">${state.people.map(personRow).join('')}</section><button class="btn" data-act="new-person">Add a person</button>`
  : '<section class="card empty"><h2>Keep track with people</h2><p>See what you still owe a friend, or how much you send your family each month.</p><button class="btn" data-act="new-person">Add a person</button></section>'}`;
function personPage() {
  const p = person(personId), bal = core.personBalance(state, p), months = core.personMonths(state, p.id);
  const txs = core.newestFirst(state.txs.filter(t => t.person === p.id));
  const sum = k => months.reduce((n, m) => n + m[k], k === 'out' ? p.before : 0);
  const plain = !bal && !p.settles, cats = core.personCategories(state, p.id);
  return `<div class="head"><button class="link" data-act="tab" data-tab="people">‹ People</button><button class="link" data-act="edit-person" data-id="${esc(p.id)}">Edit</button></div>
  <h1>${esc(p.name)}</h1>
  ${bal || p.settles ? `<section class="hero note" style="${cloth(state.people.indexOf(p))}"><span>${bal ? (bal < 0 ? 'You still owe' : 'They owe you') : 'All settled'}</span><b>${money(Math.abs(bal))}</b>${p.opening ? `<span class="small">Started with ${money(Math.abs(p.opening))} ${p.opening < 0 ? 'you owed' : 'owed to you'}</span>` : ''}</section>` : `<section class="hero note" style="${cloth(state.people.indexOf(p))}"><span>Sent in total</span><b>${money(sum('out'))}</b>${p.before ? `<span class="small">Includes ${money(p.before)} from before you started here</span>` : ''}</section>`}
  ${plain && !sum('in') ? '' : `<section class="card"><div class="pair"><div><span class="soft small">Received in total</span><b>${money(sum('in'))}</b></div><div><span class="soft small">Paid in total</span><b>${money(sum('out'))}</b></div></div></section>`}
  <button class="btn" data-act="add-for">Add a transaction</button><br>
  ${cats.length ? `<section class="card"><h2>What it was for</h2>${cats.map(c => `<div class="cat">${catBadge(c.category)}<div><div><span>${esc(c.category)}</span><span class="num">${money(c.amount)}</span></div><i style="width:${(c.amount / cats[0].amount) * 100}%"></i></div></div>`).join('')}</section>` : ''}
  ${months.length ? `<section class="card"><h2>By month</h2><table><tr><th>Month</th><th>Received</th><th>Paid</th></tr>${months.map(m => `<tr><th>${monthName(m.month, { month: 'short', year: 'numeric' })}</th><td class="num">${money(m.in)}</td><td class="num">${money(m.out)}</td></tr>`).join('')}</table></section>
  <section class="card"><h2>History</h2>${txs.map(t => `<div class="day">${new Date(`${t.date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>${txRow(t)}`).join('')}</section>` : ''}`;
}
// ---- installments ----
const shortDay = d => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dueText = d => { const n = B.daysUntil(d, core.localDate()); return n < 0 ? `was due ${shortDay(d)}` : n === 0 ? 'due today' : n === 1 ? 'due tomorrow' : `due ${shortDay(d)}`; };
const buyRow = s => `<button class="cat goal" data-act="buy" data-id="${esc(s.buy.id)}">${catBadge('Installments')}<div><div><span>${esc(s.buy.name)}</span><span class="num">${s.done} of ${s.count} paid</span></div><div class="meter save"><i style="width:${(s.done / s.count) * 100}%"></i></div><span class="soft small">${s.next ? `${money(s.left)} left · next ${dueText(s.next.due)}` : `${money(s.paid + s.buy.down)} in total`}</span></div></button>`;
/** Shown on Home when something is late or due within three days. */
const dueCards = () => B.allStandings(state, core.localDate()).filter(s => s.next && B.daysUntil(s.next.due, core.localDate()) <= 3)
  .map(s => `<section class="card nudge"><div><strong>${esc(s.buy.name)}${s.late ? `: ${s.late} late` : ''}</strong><span class="soft small">${s.late ? `${money(s.lateAmount)} ${s.late > 1 ? 'overdue' : dueText(s.next.due)}` : `${money(s.next.left)} ${dueText(s.next.due)}`}</span></div><button class="btn alt" data-act="pay-buy" data-id="${esc(s.buy.id)}">Record</button></section>`).join('');
function buysCard() {
  const list = B.allStandings(state, core.localDate()).filter(s => s.next);
  return list.length ? `<section class="card"><div class="head"><h2>Installments</h2><button class="link" data-act="tab" data-tab="buys">See all</button></div>${list.map(buyRow).join('')}</section>`
    : `<section class="card nudge"><div><strong>Installments</strong><span class="soft small">${state.buys.length ? 'Everything is paid off.' : 'Track a phone, a car or anything you pay for in parts.'}</span></div><button class="btn alt" data-act="tab" data-tab="buys">Open</button></section>`;
}
function buysPage() {
  const all = B.allStandings(state, core.localDate()), now = all.filter(s => s.next), done = all.filter(s => !s.next), sum = now.reduce((n, s) => n + s.left, 0);
  return `<div class="head"><button class="link" data-act="tab" data-tab="home">‹ Home</button></div><h1>Installments</h1>
  ${now.length ? `<section class="hero note"><span>Left to pay on everything</span><b>${money(sum)}</b></section><section class="card"><h2>Paying now</h2>${now.map(buyRow).join('')}</section>` : ''}
  ${all.length ? '' : '<section class="card empty"><h2>Bought something in parts?</h2><p>Add it once, then record each payment. Pocket keeps count of what is paid and what is left.</p><button class="btn" data-act="new-buy">Add a purchase</button></section>'}
  ${done.length ? `<section class="card"><h2>Finished</h2>${done.map(buyRow).join('')}</section>` : ''}
  ${all.length ? '<button class="btn" data-act="new-buy">Add a purchase</button>' : ''}`;
}
const otherRow = o => `<button class="row" data-act="edit-other" data-id="${esc(o.id)}">${catBadge('Installments')}<div><span>${esc(o.note || 'Payment')}</span><span class="soft small">Not from my accounts</span></div><span class="num">${money(o.amount)}</span></button>`;
const PART = { paid: () => 'Paid', late: r => (r.got ? `Late · ${money(r.left)} left` : 'Late'), part: r => `Partly paid · ${money(r.left)} left`, pending: () => 'Pending' };
const partRow = r => `<button class="row part ${r.status}" data-act="edit-part" data-v="${r.n - 1}"><span class="badge" aria-hidden="true">${r.n}</span><div><span>${shortDay(r.due)}</span><span class="soft small">${PART[r.status](r)}</span></div><span class="num">${money(r.amount)}</span></button>`;
function buyPage() {
  const b = buyOf(buyId), s = B.standing(state, b, core.localDate()), paid = s.rows.filter(r => r.status === 'paid'), open = s.rows.filter(r => r.status !== 'paid');
  const fold = (label, rows) => (rows.length ? `<details><summary>${label}</summary>${rows.map(partRow).join('')}</details>` : '');
  return `<div class="head"><button class="link" data-act="tab" data-tab="buys">‹ Installments</button><button class="link" data-act="edit-buy" data-id="${esc(b.id)}">Edit</button></div><h1>${esc(b.name)}</h1>
  <section class="hero note"><span>${s.next ? 'Left to pay' : 'All paid'}</span><b>${money(s.next ? s.left : s.paid + b.down)}</b><div class="split"><span>Paid so far<strong>${money(s.paid + b.down)}</strong></span><span>Full cost<strong>${money(s.total + b.down)}</strong></span></div></section>
  <section class="card"><div class="head"><h2>${s.done} of ${s.count} paid</h2><span class="soft">${s.pending} pending</span></div><div class="meter save"><i style="width:${(s.done / s.count) * 100}%"></i></div>
    <span class="soft small">${s.next ? `Next: ${money(s.next.left)} ${dueText(s.next.due)}. One ${B.cycleText(B.cycle(b))}, last one ${shortDay(s.end)}.` : s.extra ? `You paid ${money(s.extra)} more than planned.` : 'Nothing left to pay.'}${b.down ? ` The full cost includes a down payment of ${money(b.down)}.` : ''}${b.person ? ` For ${esc(personName(b.person))}.` : ''}</span></section>
  ${s.next ? `<button class="btn" data-act="pay-buy" data-id="${esc(b.id)}">Record a payment</button><br>` : ''}
  <section class="card"><h2>Installments</h2>${open.length ? '<p class="soft small">Tap one to change its amount.</p>' : ''}${open.slice(0, 6).map(partRow).join('')}${fold(`Show ${open.length - 6} later`, open.slice(6))}${fold(`Show ${paid.length} paid`, paid)}</section>
  <section class="card"><h2>Payments</h2>${s.payments.length ? core.newestFirst(s.payments).map(t => `<div class="day">${shortDay(t.date)}</div>${t.other ? otherRow(t) : txRow(t)}`).join('') : '<p class="soft">None recorded here yet.</p>'}${b.before ? `<p class="soft small">${b.before} paid before you added this.</p>` : ''}</section>`;
}
const lookCard = () => {
  const l = look(), cap = s => s[0].toUpperCase() + s.slice(1);
  return `<section class="card"><div class="head"><h2>Look</h2><button class="link" data-act="surprise">Surprise me</button></div>
  <span class="soft small">Colour</span><div class="looks">${Object.entries(THEMES).map(([k, t]) => `<button data-act="theme" data-v="${k}" aria-pressed="${k === l.theme}" style="--p:${t.light.bg};--c:${t.main};--w:var(--fabric)"><i></i><span>${t.label}</span></button>`).join('')}</div>
  <span class="soft small">Fabric</span><div class="looks six">${FABRICS.map(f => `<button data-act="fabric" data-v="${f}" aria-pressed="${f === l.fabric}" style="--c:var(--main);--w:var(--${f})"><i></i><span>${cap(f)}</span></button>`).join('')}</div>
  <span class="soft small">Brightness</span>${seg('mode', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], l.mode)}</section>`;
};
const more = () => `<div class="head"><button class="link" data-act="tab" data-tab="home">‹ Home</button></div><h1>Settings</h1>
  ${updateCard()}
  ${lockCard()}
  ${cloudCard()}
  ${lookCard()}
  <section class="card"><h2>Your data</h2><p class="soft small">Everything is stored on this device${state.cloud && vault ? ', with an encrypted copy in your Google Drive' : " only. If you lose the phone or delete the app, it's gone unless you have a backup"}.</p><p class="small">Last backup: ${backupInfo().at ? new Date(backupInfo().at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'never'}</p>
  <button class="btn" data-act="backup">Back up to Gmail or Drive</button><p class="soft small">${vault ? 'Backups are encrypted. You need your Pocket password to open one.' : 'Backups are readable by anyone who has the file, until you turn on the privacy lock.'} Pick Gmail and send it to yourself, or pick Drive.</p><button class="btn alt" data-act="restore">Restore a backup</button><button class="btn alt" data-act="csv">Export for Excel</button><input type="file" id="file" accept=".txt,.json,text/plain,application/json" hidden></section>
  <section class="card"><label class="f">Currency code<input id="currency" maxlength="3" autocapitalize="characters" autocomplete="off" value="${esc(state.currency)}"></label><p class="soft small">Changes the label only. Amounts are not converted.</p></section>
  <section class="card"><h2>About</h2><p class="soft small">Version ${VERSION}. Pocket looks for updates when you open it.</p><button class="btn alt" data-act="check-update">Check for updates</button></section><p class="soft small credit">Made by Irtiqa Haider</p>`;
const lockCard = () => (!vault
  ? '<section class="card"><h2>Privacy lock</h2><p class="soft small">Encrypts everything on this phone and in your backups. Opens with Face ID or your password.</p><button class="btn" data-act="lock-setup">Turn on the lock</button></section>'
  : `<section class="card"><div class="head"><h2>Privacy lock is on</h2><button class="link" data-act="lock-now">Lock now</button></div>
    <span class="soft small">Lock after leaving the app</span>${seg('after', [['0', 'At once'], ['60', '1 minute'], ['300', '5 minutes']], String(vault.after))}
    ${vault.face ? '<button class="btn alt" data-act="face-off">Stop using Face ID</button>' : '<button class="btn" data-act="face-on">Use Face ID</button>'}
    <button class="btn alt" data-act="change-password">Change password</button><button class="btn danger" data-act="lock-off">Turn off the lock</button></section>`);
const lockScreen = () => `<section class="note empty lock"><h2>Pocket is locked</h2>
  ${vault.face ? '<button class="btn" data-act="unlock-face">Unlock with Face ID</button>' : ''}
  <form data-form="unlock"><input name="username" autocomplete="username" value="Pocket" hidden><label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label><p id="lock-err" role="alert"></p><button class="btn">Unlock</button></form>
  <button class="link" data-act="cannot-unlock">I can't unlock</button></section>`;
const damaged = () => `<h1>Pocket</h1><section class="card"><h2>Your saved data couldn't be read</h2><p class="soft">Nothing has been deleted. Save a copy, then restore your latest backup.</p><button class="btn" data-act="save-broken">Save a copy</button><button class="btn alt" data-act="restore">Restore a backup</button><input type="file" id="file" accept=".txt,.json,text/plain,application/json" hidden></section>`;

function render(enter = false) {
  applyLook();
  if (locked() && !broken) { view.className = ''; view.innerHTML = lockScreen(); $('#tabs').hidden = true; $('#tabs').innerHTML = ''; return; }
  view.className = enter ? 'enter' : '';
  if (tab === 'person' && !person(personId)) tab = 'people';
  if (tab === 'buy' && !buyOf(buyId)) tab = 'buys';
  if (filter && !state.accounts.some(a => a.id === filter)) filter = '';
  view.innerHTML = broken ? damaged() : veiled({ home, activity, accounts, people, person: personPage, goals: goalsPage, buys: buysPage, buy: buyPage, more }[tab]);
  const item = (id, label, ic) => `<button data-act="tab" data-tab="${id}" ${tab === id || (id === 'people' && tab === 'person') ? 'aria-current="page"' : ''}>${icon(ic)}${label}</button>`;
  $('#tabs').hidden = !!broken;
  $('#tabs').innerHTML = item('home', 'Home', 'home') + item('activity', 'Activity', 'list') + `<button class="add" data-act="add" aria-label="Add a transaction">${icon('plus')}</button>` + item('accounts', 'Accounts', 'accounts') + item('people', 'People', 'people');
}

// ---- sheets ----
let draft = null;
const open = html => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const title = t => `<div class="head"><h2 id="sheet-title">${t}</h2><button type="button" class="icon" data-act="close" aria-label="Close">${icon('close')}</button></div>`;
const seg = (name, items, on) => `<div class="seg">${items.map(([v, l]) => `<button type="button" data-act="${name}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
const options = (sel, not) => state.accounts.filter(a => !a.archived || a.id === sel).filter(a => a.id !== not).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');

function newTx(over = {}) {
  if (!active().length) { toast('Add an account first'); return editAccount(); }
  startTx(over);
  txSheet();
}
function startTx(over) {
  const last = core.newestFirst(state.txs).sort((a, b) => b.created - a.created)[0];
  const account = active().some(a => a.id === last?.account) ? last.account : active()[0].id;
  draft = { type: 'out', amount: '', account, to: '', category: '', person: '', owed: false, buy: '', date: core.localDate(), note: '', ...over };
}
function txSheet() {
  const d = draft, t = d.type; d.direct = false;
  if (!d.account && (t === 'transfer' || !d.person)) d.account = active()[0]?.id || '';
  if (t === 'transfer' && (!d.to || d.to === d.account)) d.to = active().find(a => a.id !== d.account)?.id || '';
  const owed = t !== 'transfer' && d.person && d.owed;
  const list = t === 'transfer' || owed ? [] : [...core.CATEGORIES[t]];
  if (d.category && list.length && !list.includes(d.category)) list.push(d.category);
  open(`<form data-form="tx" novalidate>${title(d.id ? 'Edit' : 'Add')}
    ${seg('type', [['out', 'Went out'], ['in', 'Came in'], ['transfer', 'Transfer']], t)}
    ${d.id ? '' : '<button type="button" class="link" data-act="paste">Fill in from a bank message</button>'}
    <div class="amount"><span class="soft">${esc(state.currency)}</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount" value="${esc(d.amount)}"></div>
    ${t !== 'transfer' && state.people.length ? `<label class="f">Person (optional)<select name="person"><option value="">No one</option>${state.people.map(p => `<option value="${esc(p.id)}" ${p.id === d.person ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    ${d.person ? `<label class="check"><input type="checkbox" name="owed" ${d.owed ? 'checked' : ''}><span>To be settled with ${esc(personName(d.person))}<br><span class="soft small">${d.owed ? 'Changes what you owe each other. Not counted as your income or spending.' : 'Counted as your own income or spending.'}</span></span></label>` : ''}` : ''}
    ${t === 'out' && state.buys.length ? `<label class="f">Installment for (optional)<select name="buy"><option value="">Nothing</option>${state.buys.map(b => `<option value="${esc(b.id)}" ${b.id === d.buy ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` : ''}
    ${list.length ? `<span class="soft small">Category</span><div class="chips">${list.map(c => `<button type="button" data-act="cat" data-v="${esc(c)}" aria-pressed="${c === d.category}" style="--t:${catOf(c)[0]}">${catIcon(c)}${esc(c)}</button>`).join('')}</div>` : ''}
    <label class="f">${{ out: 'Paid from', in: 'Received in', transfer: 'From' }[t]}<select name="account">${options(d.account)}${t !== 'transfer' && d.person ? `<option value="" ${d.account ? '' : 'selected'}>Outside my accounts</option>` : ''}</select>${t !== 'transfer' && d.person ? '<span class="hint">For older payments, or money paid directly, choose “Outside my accounts”. Your balances stay as they are.</span>' : ''}</label>
    ${t === 'transfer' ? `<label class="f">To<select name="to">${options(d.to, d.account)}</select></label>` : ''}
    <label class="f">Date<input type="date" name="date" value="${esc(d.date)}"></label>
    <label class="f">Note (optional)<input name="note" maxlength="120" autocomplete="off" value="${esc(d.note)}"></label>
    <p class="err" role="alert"></p><button class="btn">Save</button>${d.id ? '<button type="button" class="btn danger" data-act="delete-tx">Delete</button>' : ''}</form>`);
}
/** The short form behind a shortcut: amount, account, save. Everything else is already known. */
function quickSheet() {
  const d = draft, none = d.direct && !d.account;
  open(`<form data-form="tx" novalidate>${title(esc(d.title || d.note))}
    <div class="amount"><span class="soft">${esc(state.currency)}</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Amount" value="${esc(d.amount)}"></div>
    ${d.hint && !d.other ? `<p class="soft small">${d.hint}</p>` : ''}
    ${d.amounts.length ? `<div class="chips usual" aria-label="Recent amounts">${d.amounts.map(n => `<button type="button" data-act="amount" data-v="${core.toInput(n)}">${money(n)}</button>`).join('')}</div>` : ''}
    ${d.other ? '' : `<label class="f">Paid from<select name="account">${options(d.account)}${d.direct ? `<option value="" ${none ? 'selected' : ''}>Not from my accounts</option>` : d.person ? '<option value="">Outside my accounts</option>' : ''}</select></label>`}
    ${none ? '<p class="soft small">Counts towards this purchase only. Your balances and spending stay as they are.</p>' : ''}
    ${d.direct ? `<label class="f">Date<input type="date" name="date" value="${esc(d.date)}"></label><label class="f">Note (optional)<input name="note" maxlength="120" autocomplete="off" value="${esc(d.note)}"></label>` : ''}
    <p class="err" role="alert"></p><button class="btn">Save</button>${d.other ? '<button type="button" class="btn danger" data-act="delete-other">Delete</button>' : none ? '<button type="button" class="btn alt" data-act="another">Save and add another</button>' : `<button type="button" class="btn alt" data-act="details">${d.direct ? 'More details' : 'Change date or details'}</button>`}</form>`);
  sheet.querySelector('[name=amount]').focus();
}
function readDraft() {
  const f = sheet.querySelector('form[data-form=tx]');
  if (f) {
    for (const n of ['amount', 'account', 'to', 'person', 'buy', 'date', 'note']) if (f.elements[n]) draft[n] = f.elements[n].value;
    if (f.elements.owed) draft.owed = f.elements.owed.checked;
  }
}
const fail = (msg, hint = false) => { const p = sheet.querySelector('.err'); p.textContent = msg; p.classList.toggle('hint', hint); };
/** Saves a payment that didn't come from an account. It is kept with the purchase, not in Activity. */
function saveOther(again) {
  const d = draft, amount = core.parseAmount(d.amount), b = buyOf(d.buy);
  if (!amount) return fail('Enter an amount, like 1250 or 99.50.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return fail('Pick a date.');
  const o = { id: d.other || uid(), amount, date: d.date, note: d.note.trim(), created: d.created || Date.now() }, list = b.others || [];
  if (!setOthers(b.id, d.other ? list.map(x => (x.id === o.id ? o : x)) : [...list, o])) return;
  const s = B.standing(state, buyOf(b.id), core.localDate());
  toast(`${b.name}: ${s.done} of ${s.count} paid`);
  if (!again || !s.next) return sheet.close();
  payBuy(b.id, { account: '', amount: '', date: d.date });
}
const setOthers = (id, others) => commit({ ...state, buys: state.buys.map(b => { if (b.id !== id) return b; const { others: old, ...rest } = b; return others.length ? { ...rest, others } : rest; }) });
function saveTx() {
  readDraft();
  if (draft.direct && !draft.account) return saveOther();
  const d = draft, amount = core.parseAmount(d.amount);
  if (!amount) return fail('Enter an amount, like 1250 or 99.50.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return fail('Pick a date.');
  if (d.type === 'transfer' && !d.to) return fail('Add a second account to transfer between.');
  const who = d.type !== 'transfer' && d.person ? { person: d.person } : {}, owed = !!who.person && d.owed;
  if (d.type !== 'transfer' && !owed && !d.category) return fail('Pick a category.');
  const t = { id: d.id || uid(), type: d.type, amount, account: d.account, date: d.date, note: d.note.trim(), created: d.created || Date.now(), ...(d.type === 'out' && buyOf(d.buy) ? { buy: d.buy } : {}), ...(d.type === 'transfer' ? { to: d.to } : { ...who, ...(owed ? { owed: true } : { category: d.category }) }) };
  const txs = d.id ? state.txs.map(x => (x.id === d.id ? t : x)) : [...state.txs, t];
  month = t.date.slice(0, 7);
  if (!commit({ ...state, txs })) return;
  sheet.close();
  const b = t.buy && buyOf(t.buy), s = b && B.standing(state, b, core.localDate());
  toast(s ? `${b.name}: ${s.done} of ${s.count} paid` : 'Saved');
}
const pasteSheet = () => open(`<form data-form="paste">${title('From a bank message')}<label class="f">Paste the SMS or notification<textarea name="msg" placeholder="PKR 2,500 debited from A/C 1234…"></textarea></label><p class="soft small">It stays on this phone. You check the details before saving.</p><p class="err" role="alert"></p><button class="btn">Read message</button></form>`);

let acct = null;
const freeColor = () => { const i = COLORS.findIndex((_, n) => !state.accounts.some(a => a.color === n)); return i < 0 ? state.accounts.length % COLORS.length : i; };
function editAccount(id) {
  const a = state.accounts.find(x => x.id === id);
  const bal = a ? core.balance(state, a) : 0;
  acct = { a, kind: a?.kind || 'Bank', bal, color: a?.color ?? freeColor() };
  open(`<form data-form="account" novalidate>${title(a ? 'Edit account' : 'Add an account')}
    <label class="f">Name<input name="name" maxlength="40" autocomplete="off" placeholder="e.g. HBL, Easypaisa, Savings" value="${esc(a?.name)}"></label>
    ${seg('kind', core.ACCOUNT_KINDS.map(k => [k, k]), acct.kind)}
    <span class="soft small">Cloth</span><div class="swatches">${COLORS.map(([n], i) => `<button type="button" data-act="color" data-v="${i}" style="${cloth(i)}" aria-label="${n}" aria-pressed="${i === acct.color}"></button>`).join('')}</div>
    <label class="f">Balance right now (${esc(state.currency)})<input name="bal" inputmode="decimal" autocomplete="off" placeholder="0" value="${a ? core.toInput(bal) : ''}"></label>
    <label class="check"><input type="checkbox" name="owed" ${bal < 0 ? 'checked' : ''}>I owe this amount (credit card or overdraft)</label>
    <label class="f">Last 4 digits (optional, matches bank messages)<input name="last4" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(a?.last4)}"></label>
    <p class="err" role="alert"></p><button class="btn">Save</button>
    ${a ? `<button type="button" class="btn alt" data-act="archive">${a.archived ? 'Bring back' : 'Archive'}</button>${state.txs.some(t => t.account === id || t.to === id) || state.goals.some(g => g.account === id) ? '' : '<button type="button" class="btn danger" data-act="delete-account">Delete</button>'}` : ''}</form>`);
}
function saveAccount(form) {
  const f = form.elements, name = f.name.value.trim(), last4 = f.last4.value.trim(), { a } = acct;
  const typed = core.parseAmount(f.bal.value.trim() || '0');
  if (!name) return fail('Give the account a name.');
  if (state.accounts.some(x => x.id !== a?.id && x.name.toLowerCase() === name.toLowerCase())) return fail('You already have an account with that name.');
  if (typed === null) return fail('Enter the balance as a number, like 25000.');
  if (last4 && !/^\d{4}$/.test(last4)) return fail('Enter exactly 4 digits, or leave it empty.');
  if (a && acct.kind !== 'Savings' && state.goals.some(g => g.account === a.id)) return fail('A savings goal uses this account. Change the goal first.');
  const bal = f.owed.checked && typed ? -typed : typed;
  // Changing the balance shifts the starting point; it never invents income or spending.
  const next = { id: a?.id || uid(), name, kind: acct.kind, color: acct.color, last4, opening: bal - (a ? core.movement(state, a.id) : 0), archived: !!a?.archived };
  if (commit({ ...state, accounts: a ? state.accounts.map(x => (x.id === a.id ? next : x)) : [...state.accounts, next] })) { sheet.close(); toast('Saved'); }
}

let gf = null;
const pct = n => `${Math.round(n * 100)}%`;
function editGoal(id, kind = 'emergency') {
  const g = state.goals.find(x => x.id === id), k = g?.kind || kind, c = g?.calc || {}, u = plan.usual(state, core.localDate());
  const amt = v => (v ? core.toInput(v) : '');
  gf = { g, kind: k, v: {
    name: g?.name ?? GOALS[k][0], date: g?.date ?? '', account: g?.account ?? savingsAccounts()[0]?.id ?? '', target: g ? core.toInput(g.target) : '',
    per: amt(c.per ?? (u?.months ? Math.ceil(plan.essentials(u) / 1e5) * 1e5 : 0)), months: c.months ?? 6,
    price: amt(c.price), deposit: amt(c.deposit), years: c.years ?? 5, rate: c.rate ?? '' } };
  goalSheet();
}
function readGoal() { for (const el of sheet.querySelectorAll('[data-form=goal] [name]')) gf.v[el.name] = el.value; }
/** The goal's amount and working, or an error to show. */
function workOut() {
  const { v, kind } = gf, num = s => (/^\d+(\.\d+)?$/.test(String(s).trim().replace(',', '.')) ? Number(String(s).trim().replace(',', '.')) : null);
  if (kind === 'other') { const target = core.parseAmount(v.target); return target ? { target, calc: {} } : { error: 'Enter how much you need.' }; }
  if (kind === 'emergency') {
    const per = core.parseAmount(v.per), months = num(v.months);
    return per && months >= 1 && months <= 36 ? { target: Math.round(per * months), calc: { per, months } } : { error: 'Enter the monthly amount, and 1 to 36 months.' };
  }
  const price = core.parseAmount(v.price), deposit = core.parseAmount(v.deposit), years = num(v.years), rate = String(v.rate).trim() ? num(v.rate) : undefined;
  if (!price) return { error: 'Enter the car price.' };
  if (!deposit || deposit > price) return { error: 'Enter a down payment that is not more than the price.' };
  if (!(years >= 1 && years <= 10)) return { error: 'Enter 1 to 10 years.' };
  if (rate === null || rate > 60) return { error: 'Enter the yearly markup as a number, like 15.' };
  return { target: deposit, calc: { price, deposit, years, ...(rate === undefined ? {} : { rate }) } };
}
function goalOutcome() {
  const r = workOut();
  if (r.error) return '';
  if (gf.kind === 'other') return '';
  if (gf.kind === 'emergency') return `<strong>Target: ${money(r.target)}</strong>`;
  const c = r.calc, lines = [], share = c.deposit / c.price;
  if (share < 0.3) lines.push(`That is ${pct(share)} down. Banks were asking for at least 30% (${money(Math.ceil(c.price * 0.3))}) when last checked, in late 2025.`);
  if (c.price - c.deposit > 3e8) lines.push('That loan is above the PKR 3,000,000 limit in force in late 2025. Check with your bank.');
  if (c.rate === undefined) return `<strong>${pct(share)} down, ${money(c.price - c.deposit)} on installments</strong>${lines.map(l => `<p>${l}</p>`).join('')}<p>Add the markup your bank quotes to see the monthly payment.</p>`;
  const p = plan.carPlan(c), a = plan.advise(state, core.localDate()), u = a.usual;
  if (u) {
    if (p.monthly <= a.safe) lines.push(`This fits. You usually have about ${money(a.spare)} left each month.`);
    else if (p.monthly <= a.spare) lines.push(`Tight. It would use most of the ${money(a.spare)} you usually have left, with little room for surprises.`);
    else lines.push(`Too much right now. You usually have ${money(Math.max(0, a.spare))} left each month.`);
    const most = a.safe ? plan.carLimit(c, a.safe) : 0;
    if (p.monthly > a.safe && most > c.deposit) lines.push(`With this down payment, a car up to about ${money(most)} would fit comfortably.`);
  } else lines.push('Record a full month, or add your usual month in the plan, to see if you can afford this.');
  return `<strong>${money(p.monthly)} a month for ${c.years} year${c.years === 1 ? '' : 's'}</strong><p>${money(p.markup)} in markup, ${money(p.total)} paid in total.</p>${lines.map(l => `<p>${l}</p>`).join('')}<p>Insurance, registration and fuel are extra.</p>`;
}
function goalSheet() {
  const { g, kind, v } = gf, field = (n, label, extra = '') => `<label class="f">${label}<input name="${n}" inputmode="decimal" autocomplete="off" value="${esc(v[n])}" ${extra}></label>`, cur = esc(state.currency);
  open(`<form data-form="goal" novalidate>${title(g ? 'Edit goal' : 'Add a goal')}${seg('goal-kind', [['emergency', 'Emergency'], ['car', 'Car'], ['other', 'Other']], kind)}
    <label class="f">Name<input name="name" maxlength="40" autocomplete="off" value="${esc(v.name)}"></label>
    ${{ emergency: `<div class="two">${field('per', `One month of costs (${cur})`)}${field('months', 'Months to cover')}</div>`,
      car: `<div class="two">${field('price', `Car price (${cur})`)}${field('deposit', `Down payment (${cur})`)}</div><div class="two">${field('years', 'Years to pay')}${field('rate', 'Yearly markup %', 'placeholder="Ask your bank"')}</div>`,
      other: field('target', `How much you need (${cur})`) }[kind]}
    <div class="outcome" id="outcome" aria-live="polite">${goalOutcome()}</div>
    <label class="f">${kind === 'car' ? 'Have the down payment by' : 'Reach it by'} (optional)<input type="month" name="date" min="${core.localDate().slice(0, 7)}" value="${esc(v.date)}"></label>
    <label class="f">Keep it in<select name="account">${savingsAccounts().map(a => `<option value="${esc(a.id)}" ${a.id === v.account ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="" ${v.account ? '' : 'selected'}>A new savings account</option></select></label>
    <p class="err" role="alert"></p><button class="btn">Save</button>${g ? '<button type="button" class="btn danger" data-act="delete-goal">Delete</button>' : ''}</form>`);
}
function saveGoal() {
  readGoal();
  const { g, kind, v } = gf, r = workOut(), name = v.name.trim(), date = v.date.trim();
  if (!name) return fail('Give the goal a name.');
  if (r.error) return fail(r.error);
  if (date && !/^\d{4}-(0[1-9]|1[0-2])$/.test(date)) return fail('Enter the month like 2027-06, or leave it empty.');
  let accounts = state.accounts, account = v.account;
  if (!account) {
    let label = name; for (let i = 2; accounts.some(a => a.name.toLowerCase() === label.toLowerCase()); i++) label = `${name} ${i}`;
    account = uid(); accounts = [...accounts, { id: account, name: label, kind: 'Savings', last4: '', opening: 0, archived: false, color: freeColor() }];
  }
  const next = { id: g?.id || uid(), name, kind, target: r.target, date, account, calc: r.calc };
  if (commit({ ...state, accounts, goals: g ? state.goals.map(x => (x.id === g.id ? next : x)) : kind === 'emergency' ? [next, ...state.goals] : [...state.goals, next] })) { sheet.close(); toast('Saved'); }
}
const estimateSheet = () => open(`<form data-form="estimate" novalidate>${title('Your usual month')}<p class="soft">A rough guess is fine. Once you've recorded a full month, your real numbers take over.</p>
  <label class="f">Usually comes in (${esc(state.currency)})<input name="in" inputmode="decimal" autocomplete="off" value="${state.plan ? core.toInput(state.plan.in) : ''}"></label>
  <label class="f">Usually goes out (${esc(state.currency)})<input name="out" inputmode="decimal" autocomplete="off" value="${state.plan ? core.toInput(state.plan.out) : ''}"></label>
  <p class="err" role="alert"></p><button class="btn">Save</button></form>`);
function saveEstimate(form) {
  const i = core.parseAmount(form.elements.in.value), o = core.parseAmount(form.elements.out.value);
  if (i === null || o === null) return fail('Enter both amounts, like 150000.');
  if (commit({ ...state, plan: { in: i, out: o } })) { sheet.close(); toast('Saved'); }
}

let bf = null;
function editBuy(id) {
  const b = buyOf(id), cur = esc(state.currency), every = B.cycle(b || {});
  bf = b || null;
  open(`<form data-form="buy" novalidate>${title(b ? 'Edit purchase' : 'Add a purchase')}
    <label class="f">What is it?<input name="name" maxlength="40" autocomplete="off" placeholder="e.g. Phone, Car, Fridge" value="${esc(b?.name)}"></label>
    ${b ? '' : `<label class="f">One installment (${cur})<input name="amount" inputmode="decimal" autocomplete="off"><span class="hint">If they vary, enter the usual one. You can change any of them later.</span></label>`}
    <div class="two"><label class="f">How many in total<input name="count" inputmode="numeric" autocomplete="off" value="${b ? b.amounts.length : ''}"></label><label class="f">Already paid<input name="before" inputmode="numeric" autocomplete="off" placeholder="0" value="${b?.before || ''}"></label></div>
    <div class="two"><label class="f">One is due every<input name="every" inputmode="numeric" autocomplete="off" value="${every.n}"></label><label class="f">Time<select name="unit">${B.UNITS.map(u => `<option value="${u}" ${u === every.unit ? 'selected' : ''}>${{ week: 'Week(s)', month: 'Month(s)', year: 'Year(s)' }[u]}</option>`).join('')}</select></label></div>
    <label class="f">First installment was or is due<input type="date" name="first" value="${esc(b?.first ?? core.localDate())}"></label>
    <label class="f">Down payment (optional, ${cur})<input name="down" inputmode="decimal" autocomplete="off" placeholder="0" value="${b?.down ? core.toInput(b.down) : ''}"><span class="hint">Added to the full cost only. If you're paying it now, also add it as money out.</span></label>
    ${state.people.length ? `<label class="f">For someone else? (optional)<select name="person"><option value="">No, it's mine</option>${state.people.map(p => `<option value="${esc(p.id)}" ${p.id === b?.person ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <div class="outcome" id="outcome" aria-live="polite"></div>
    <p class="err" role="alert"></p><button class="btn">Save</button>${b ? '<button type="button" class="btn danger" data-act="delete-buy">Delete</button>' : ''}</form>`);
  buyOutcome();
}
/** The purchase as typed, or an error to show. */
function readBuy() {
  const f = sheet.querySelector('[data-form=buy]').elements, whole = s => (/^\d+$/.test(s.trim()) ? Number(s) : null);
  const name = f.name.value.trim(), amount = bf ? null : core.parseAmount(f.amount.value), count = whole(f.count.value), before = whole(f.before.value || '0'), every = { n: whole(f.every.value), unit: f.unit.value }, down = core.parseAmount(f.down.value.trim() || '0');
  if (!name) return { error: 'Give it a name.' };
  if (!bf && !amount) return { error: 'Enter the amount of one installment.' };
  if (!(count >= 1 && count <= 360)) return { error: 'Enter how many installments there are, from 1 to 360.' };
  if (before === null || before > count) return { error: `Enter how many are already paid, from 0 to ${count}.` };
  if (!(every.n >= 1 && every.n <= 60)) return { error: 'Enter how often one is due, from 1 to 60.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.first.value)) return { error: 'Pick the first due date.' };
  if (down === null) return { error: 'Enter the down payment as a number, or leave it empty.' };
  return { buy: { id: bf?.id || uid(), name, first: f.first.value, amounts: bf ? B.resize(bf.amounts, count) : Array(count).fill(amount), before, down, ...(f.person?.value ? { person: f.person.value } : {}), ...(every.n === 1 && every.unit === 'month' ? {} : { every }), ...(bf?.others ? { others: bf.others } : {}) } };
}
function buyOutcome() {
  const { buy: b } = readBuy();
  $('#outcome').innerHTML = b ? `<strong>Full cost ${money(b.amounts.reduce((n, a) => n + a, b.down))}</strong><p>${b.amounts.length - b.before} left to pay, one ${B.cycleText(B.cycle(b))}. The last one is due ${shortDay(B.dueDate(b.first, b.amounts.length - 1, B.cycle(b)))}.</p>` : '';
}
function saveBuy() {
  const { buy: b, error } = readBuy();
  if (error) return fail(error);
  if (commit({ ...state, buys: bf ? state.buys.map(x => (x.id === b.id ? b : x)) : [...state.buys, b] })) { sheet.close(); toast('Saved'); }
}
function payBuy(id, over = {}) {
  const b = buyOf(id), { next } = B.standing(state, b, core.localDate());
  if (!active().length) { toast('Add an account first'); return editAccount(); }
  startTx({ direct: true, category: 'Installments', buy: id, person: b.person || '', owed: !!person(b.person)?.settles, amount: core.toInput(next.left), amounts: [], title: b.name,
    hint: `${money(next.left)} is left on installment ${next.n}. Pay less, and the rest stays pending. Pay more, and it counts towards the next one.`, ...over });
  quickSheet(); sheet.querySelector('[name=amount]').select();
}
function editOther(id) {
  const b = buyOf(buyId), o = b.others.find(x => x.id === id);
  startTx({ direct: true, other: id, buy: b.id, account: '', amount: core.toInput(o.amount), amounts: [], date: o.date, note: o.note, created: o.created, title: b.name });
  quickSheet();
}
let pf = null;
function editPart(i) {
  const b = buyOf(buyId); pf = { i, later: false };
  open(`<form data-form="part" novalidate>${title(`Installment ${i + 1}`)}<p class="soft">Due ${shortDay(B.dueDate(b.first, i, B.cycle(b)))}</p><label class="f">Amount (${esc(state.currency)})<input name="amount" inputmode="decimal" autocomplete="off" value="${core.toInput(b.amounts[i])}"></label>
    ${i < b.amounts.length - 1 ? seg('later', [['no', 'Only this one'], ['yes', 'This and later']], 'no') : ''}<p class="err" role="alert"></p><button class="btn">Save</button></form>`);
}
function savePart(form) {
  const amount = core.parseAmount(form.elements.amount.value);
  if (!amount) return fail('Enter an amount, like 15000.');
  if (commit({ ...state, buys: state.buys.map(b => (b.id === buyId ? { ...b, amounts: B.changeAmount(b.amounts, pf.i, amount, pf.later) } : b)) })) { sheet.close(); toast('Saved'); }
}

let pers = null;
function editPerson(id) {
  const p = person(id), bal = p ? core.personBalance(state, p) : 0;
  pers = { p, settles: p ? p.settles : true, side: bal > 0 ? 'them' : 'me' };
  open(`<form data-form="person" novalidate>${title(p ? 'Edit person' : 'Add a person')}
    <label class="f">Name<input name="name" maxlength="40" autocomplete="off" value="${esc(p?.name)}"></label>
    <span class="soft small">Usually with this person</span>${seg('settles', [['yes', 'We settle up'], ['no', 'Just keep a record']], pers.settles ? 'yes' : 'no')}
    <div id="settle-part" ${pers.settles ? '' : 'hidden'}><label class="f">Unsettled amount (${esc(state.currency)})<input name="bal" inputmode="decimal" autocomplete="off" placeholder="0" value="${bal ? core.toInput(bal) : ''}"><span class="hint">Enter what is left today. Or enter the amount you started with, then add each past payment.</span></label>
    ${seg('side', [['me', 'I owe them'], ['them', 'They owe me']], pers.side)}</div>
    <div id="record-part" ${pers.settles ? 'hidden' : ''}><label class="f">Already sent before today (${esc(state.currency)})<input name="before" inputmode="decimal" autocomplete="off" placeholder="0" value="${p?.before ? core.toInput(p.before) : ''}"><span class="hint">Optional. Added to the total only, not to your spending. Leave out anything you will add one by one.</span></label></div>
    <p class="err" role="alert"></p><button class="btn">Save</button>${p && !state.txs.some(t => t.person === id) && !state.buys.some(b => b.person === id) ? '<button type="button" class="btn danger" data-act="delete-person">Delete</button>' : ''}</form>`);
}
function savePerson(form) {
  const f = form.elements, name = f.name.value.trim(), { p } = pers, typed = core.parseAmount(f.bal.value.trim() || '0');
  if (!name) return fail('Enter a name.');
  if (state.people.some(x => x.id !== p?.id && x.name.toLowerCase() === name.toLowerCase())) return fail('You already have someone with that name.');
  if (typed === null) return fail('Enter the amount as a number, like 25000.');
  const before = core.parseAmount(f.before.value.trim() || '0');
  if (before === null) return fail('Enter the amount already sent as a number, like 500000.');
  const bal = !pers.settles ? (p ? core.personBalance(state, p) : 0) : pers.side === 'me' && typed ? -typed : typed;
  const next = { id: p?.id || uid(), name, settles: pers.settles, before: pers.settles ? p?.before || 0 : before, opening: bal - (p ? core.personMovement(state, p.id) : 0) };
  if (commit({ ...state, people: p ? state.people.map(x => (x.id === p.id ? next : x)) : [...state.people, next] })) { sheet.close(); toast('Saved'); }
}
const press = b => b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));

// ---- files ----
async function saveFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.maxTouchPoints && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
let incoming = null, sealedFile = null, filePassword = null;
async function chooseBackup(file) {
  filePassword = null;
  try {
    const text = await file.text();
    sealedFile = V.parseBackup(text);
    if (sealedFile) return open(`<form data-form="open-backup">${title('This backup is encrypted')}<label class="f">Pocket password when it was made<input name="password" type="password" autocomplete="current-password"></label><p class="err" role="alert"></p><button class="btn">Open backup</button></form>`);
    incoming = core.readBackup(text);
  } catch (e) { return toast(e.message); }
  confirmRestore();
}
async function openBackup(form) {
  const password = form.elements.password.value, key = await V.unlockWithPassword(sealedFile, password);
  if (!key) return fail("That password doesn't open this backup.");
  try { incoming = core.readBackup(await V.readData(sealedFile, key)); } catch { return fail('That backup is damaged.'); }
  filePassword = password; confirmRestore();
}
async function restoreNow() {
  if (broken) { localStorage.removeItem(VAULT_KEY); vault = null; vkey = null; broken = null; }
  const password = filePassword, next = incoming; filePassword = null; incoming = null; sealedFile = null;
  if (password && !vault) await startLock(password, next); // a protected backup stays protected on a new phone
  else if (!commit(next)) return;
  markBackup({ at: Date.now(), dirty: false }); render();
  if (password && !vault?.face && await V.faceAvailable()) faceSheet(); else sheet.close();
  toast('Restored');
}

// ---- privacy lock ----
let working = false;
/** Encryption takes a moment, so ignore repeat taps until it finishes. */
async function once(job) { if (working) return; working = true; try { await job(); } catch (e) { console.error(e); toast('Something went wrong. Nothing was changed.'); } finally { working = false; } }

async function startLock(password, data) {
  const made = await V.createVault(password, JSON.stringify(data));
  localStorage.setItem(VAULT_KEY, JSON.stringify(made.vault)); // the encrypted copy is checked and saved before the readable one goes
  localStorage.removeItem(KEY); vault = made.vault; vkey = made.key; state = data;
}
const passwordFields = `<input name="username" autocomplete="username" value="Pocket" hidden><label class="f">New password (at least 10 characters)<input name="password" type="password" autocomplete="new-password"></label><label class="f">Type it again<input name="again" type="password" autocomplete="new-password"></label>`;
const setupSheet = () => open(`<form data-form="lock-setup" novalidate>${title('Turn on the lock')}<p class="soft">Choose a password for Pocket. Face ID comes next, so you'll rarely type it.</p>${passwordFields}
  <label class="check"><input type="checkbox" name="kept"><span>I've saved this password somewhere safe. If I lose it, nobody can recover my backups.</span></label><p class="err" role="alert"></p><button class="btn">Turn on</button></form>`);
function newPassword(form) {
  const p = form.elements.password.value, weak = V.weakPassword(p);
  if (weak) return fail(weak);
  if (p !== form.elements.again.value) return fail("The two passwords don't match.");
  return p;
}
async function setupLock(form) {
  const p = newPassword(form); if (!p) return;
  if (!form.elements.kept.checked) return fail('Save the password first, then tick the box.');
  await startLock(p, state); render();
  if (await V.faceAvailable()) faceSheet(); else { sheet.close(); toast('The lock is on'); }
}
let newFace = null;
function faceSheet() { newFace = null; open(`${title('Use Face ID?')}<p>Open Pocket with a look. Your iPhone will offer to save a passkey: that is the key to this app.</p><p class="soft small">Your password still works if Face ID doesn't.</p><p class="err" role="alert"></p><button class="btn" data-act="face-go">Use Face ID</button><button class="btn alt" data-act="close">Not now</button>`); }
async function turnOnFace() {
  try {
    if (!newFace) newFace = await V.registerFace();
    // Some iPhones only hand over the secret on a second look, which needs its own tap.
    else newFace.secret = await V.askFace(newFace.id, newFace.salt);
  } catch { return fail("Face ID didn't finish. Tap to try again."); }
  if (!newFace.secret) {
    if (newFace.asked) { newFace = null; return fail("This iPhone can't use Face ID for encryption. It needs iOS 18 or later. Your password still protects everything."); }
    newFace.asked = true; return fail('Almost done. Tap once more to confirm.', true);
  }
  const f = newFace, key = vkey;
  await updateVault(v => V.addFace(v, key, f.id, f.salt, f.secret));
  newFace = null; render(); sheet.close(); toast('Face ID is on');
}
let scriptText = '';
fetch('google-backup.txt').then(r => (r.ok ? r.text() : '')).then(t => { scriptText = t; }).catch(() => {}); // ready before the tap, as iPhone only allows copying right away
let faceAsk = null;
async function faceUnlockKey() {
  faceAsk?.abort(); const ask = faceAsk = new AbortController();
  try {
    const secret = await V.askFace(vault.face.id, vault.face.salt, ask.signal);
    return secret && await V.unlockWithFace(vault, secret);
  } finally { if (faceAsk === ask) { faceAsk = null; faceEnded = Date.now(); } }
}
let faceEnded = 0;
/** Asks by itself when Pocket opens or comes back. iPhone may refuse without a tap; the button is there for that. */
function offerFace() {
  if (!locked() || broken || !vault.face || faceAsk || working || sheet.open || Date.now() - faceEnded < 3000) return;
  faceUnlockKey().then(key => key && locked() && unlock(key)).catch(() => {});
}
/** Five wrong passwords start a wait that doubles each time. */
const waitLeft = () => Math.ceil((stored(TRIES_KEY, { until: 0 }).until - Date.now()) / 1000);
async function tryPassword(password) {
  if (waitLeft() > 0) return { error: `Too many tries. Wait ${waitLeft()} seconds.` };
  const key = await V.unlockWithPassword(vault, password);
  if (key) { localStorage.removeItem(TRIES_KEY); return { key }; }
  const n = (stored(TRIES_KEY, { n: 0 }).n || 0) + 1;
  localStorage.setItem(TRIES_KEY, JSON.stringify({ n, until: n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0 }));
  return { error: 'Wrong password.' };
}
async function unlock(key) {
  const text = await V.readData(vault, key);
  state = core.readBackup(text); vkey = key;
  localStorage.removeItem(KEY); // left over only if the app closed halfway through turning the lock on or off
  if (state.cloud && backupInfo().dirty) syncSoon(1500);
  tab = 'home'; month = core.localDate().slice(0, 7); lastTouch = Date.now(); render(true);
}
const lockError = m => { const p = $('#lock-err'); if (p) p.textContent = m; };
async function lock() {
  if (!vault || !vkey) return;
  await saving;
  if (!vkey) return; // already locked while waiting
  vkey = null; state = core.emptyState(); draft = acct = pers = gf = incoming = sealedFile = filePassword = newFace = null; query = filter = personId = '';
  sheet.innerHTML = ''; if (sheet.open) sheet.close();
  render(); applyUpdate();
}
/** Asks for Face ID or the password again before a change that weakens the lock. */
let afterCheck = null;
function checkFirst(heading, then) {
  afterCheck = then;
  open(`<form data-form="check">${title(heading)}${vault.face ? '<button type="button" class="btn" data-act="check-face">Confirm with Face ID</button><br>' : ''}<label class="f">Password<input name="password" type="password" autocomplete="current-password"></label><p class="err" role="alert"></p><button class="btn ${vault.face ? 'alt' : ''}">Confirm with password</button></form>`);
}
const passed = key => { const next = afterCheck; afterCheck = null; return next(key); };
const newPasswordSheet = () => open(`<form data-form="new-password" novalidate>${title('Choose a new password')}${passwordFields}<p class="soft small">Older backups still need the password they were made with.</p><p class="err" role="alert"></p><button class="btn">Change password</button></form>`);
async function turnOffLock() {
  await saving;
  localStorage.setItem(KEY, JSON.stringify(state)); localStorage.removeItem(VAULT_KEY); vault = null; vkey = null;
  render(); sheet.close(); toast('The lock is off');
}
async function backUp() {
  const sent = state;
  if (vault) await saving;
  if (await saveFile(`pocket-backup-${core.localDate()}.txt`, vault ? V.exportBackup(vault) : JSON.stringify(sent), 'text/plain')) { markBackup({ at: Date.now(), dirty: state !== sent }); render(); if (sheet.open) sheet.close(); }
}

// ---- automatic Google backup: only ever sends the encrypted copy ----
let changes = 0, sent = 0, syncTimer = null, syncing = null, syncError = '', target = null; // target outlives the lock, so a last change still gets sent
function syncSoon(wait = 6000) { changes++; target = state.cloud || null; clearTimeout(syncTimer); if (target) syncTimer = setTimeout(sync, wait); }
function sync() {
  clearTimeout(syncTimer);
  if (!target || !vault || sent === changes) return syncing;
  return syncing ??= (async () => {
    const upTo = changes, to = target;
    try {
      await saving;
      await send(to.url, JSON.stringify({ ...JSON.parse(V.exportBackup(vault)), device: to.device }));
      sent = upTo; syncError = ''; markBackup({ at: Date.now(), dirty: changes !== sent });
    } catch (e) { syncError = navigator.onLine === false ? 'No internet. It will try again.' : e.name === 'TypeError' || e.name === 'TimeoutError' ? "Couldn't reach Google. It will try again." : e.message; }
    syncing = null;
    if (!syncError && changes !== sent) syncTimer = setTimeout(sync, 6000);
    if (!locked() && !sheet.open && ['more', 'home'].includes(tab)) render();
  })();
}
addEventListener('online', () => sync());
const cloudCard = () => {
  const at = backupInfo().at, head = '<h2>Automatic Google backup</h2>';
  if (!vault) return `<section class="card">${head}<p class="soft small">${state.cloud ? 'Paused while the privacy lock is off.' : 'Saves to your Google Drive by itself. Turn on the privacy lock first, so only encrypted backups leave this phone.'}</p></section>`;
  if (!state.cloud) return `<section class="card">${head}<p class="soft small">Set it up once, then every change is saved to your Google Drive by itself. Always encrypted.</p><button class="btn" data-act="cloud-setup">Set up</button></section>`;
  return `<section class="card">${head}<p>${syncError ? `<strong>Not saved yet.</strong> ${esc(syncError)}` : at ? `On. Last saved ${new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'On. Saving soon.'}</p><button class="btn alt" data-act="cloud-now">Save now</button><button class="btn danger" data-act="cloud-off">Disconnect</button></section>`;
};
const cloudSheet = () => open(`<form data-form="cloud" novalidate>${title('Automatic Google backup')}<p>Do steps 1 to 5 once, on a computer if you can. Use your personal Gmail.</p>
  <ol class="steps"><li>Open <strong>${esc(location.host + location.pathname)}google-backup.txt</strong> and copy all of it.</li><li>Go to <strong>script.google.com</strong>, choose <strong>New project</strong>, delete what's there and paste. Save.</li>
  <li>Choose <strong>Deploy → New deployment</strong>, then the gear icon and <strong>Web app</strong>.</li><li>Set <strong>Execute as: Me</strong> and <strong>Who has access: Anyone</strong>. Deploy, and allow access to your own Drive.</li><li>Copy the <strong>Web app URL</strong>. Treat it like a password.</li></ol>
  <button type="button" class="btn alt" data-act="copy-script">Copy the script here instead</button><br>
  <label class="f">Web app URL<input name="url" type="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/…/exec"></label><p class="err" role="alert"></p><button class="btn">Connect</button></form>`);
async function connectCloud(form) {
  const url = cloudUrl(form.elements.url.value);
  if (!url) return fail('That should start with https://script.google.com/ and end with /exec.');
  fail('Checking with Google…', true);
  try { await send(url, JSON.stringify({ pocket: 'hello' })); }
  catch (e) { return fail(e.name === 'TypeError' || e.name === 'TimeoutError' ? "Couldn't reach it. Check your internet, and that access is set to Anyone." : e.message); }
  if (!commit({ ...state, cloud: { url, device: Array.from(V.randomBytes(4), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('') } })) return;
  await sync(); sheet.close(); render(); toast(syncError ? 'Connected. It will save soon.' : 'Connected and saved to Google');
}

// ---- updates ----
let registration = null, updateReady = false, updateWanted = false, shownAt = Date.now(), checkedAt = Date.now();
async function updateNow() { await saving; location.reload(); }
/** Switches to a new version by itself only when nothing can be interrupted; otherwise Home and Settings offer it. */
function applyUpdate() {
  if (!updateReady) return;
  const quiet = !sheet.open && !working && (vault ? locked() && !faceAsk && !$('[data-form=unlock] [name=password]')?.value : Date.now() - shownAt < 8000);
  if (updateWanted || quiet) return updateNow();
  if (!locked() && !sheet.open && ['more', 'home'].includes(tab)) render();
}
const updateCard = () => (updateReady ? '<section class="card nudge"><div><strong>Update ready</strong><span class="soft small">A new version of Pocket. Your data stays as it is.</span></div><button class="btn alt" data-act="update-now">Update</button></section>' : '');
async function checkForUpdate() {
  if (updateReady) return updateNow();
  if (!registration) return toast("Updates aren't available here");
  toast('Checking…');
  try { await Promise.race([registration.update(), new Promise((_, no) => setTimeout(no, 15000, new Error('slow')))]); }
  catch { return toast("Couldn't check. Try again when you're online."); }
  if (updateReady) return updateNow();
  if (registration.installing || registration.waiting) { updateWanted = true; toast('Updating…'); } else toast('You have the latest version');
}
if ('serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller; // the very first install isn't an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { updateReady = true; applyUpdate(); } had = true; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    shownAt = Date.now(); applyUpdate();
    if (Date.now() - checkedAt > 60000) { checkedAt = Date.now(); registration?.update().catch(() => {}); }
  });
}

let lastTouch = Date.now(), leftAt = 0;
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, () => { lastTouch = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if (vkey && Date.now() - lastTouch > 300000) lock(); }, 15000); // left open and untouched for five minutes
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) {
    if (vkey) { sync(); leftAt = Date.now(); document.documentElement.setAttribute('data-away', ''); if (!vault.after) lock(); }
    return;
  }
  // The cover must always come off, including when Pocket locked itself while away.
  try { if (vkey && Date.now() - leftAt >= vault.after * 1000) await lock(); }
  finally { document.documentElement.removeAttribute('data-away'); }
  offerFace();
});

function confirmRestore() {
  open(`${title('Restore this backup?')}<p>It has ${incoming.accounts.length} accounts, ${incoming.people.length} people and ${incoming.txs.length} transactions. It will replace the ${state.accounts.length} accounts and ${state.txs.length} transactions here now.</p><button class="btn" data-act="confirm-restore">Replace my data</button><button class="btn alt" data-act="close">Cancel</button>`);
}

// ---- events ----
/** First tap arms the button, second tap acts. */
const armed = (b, label) => { if (b.dataset.armed) return true; b.dataset.armed = 1; b.textContent = label; return false; };
const actions = {
  flip: b => flipCard(b),
  tab: b => { tab = b.dataset.tab; flipped = false; if (tab === 'activity') filter = ''; render(true); scrollTo(0, 0); },
  month: b => { month = core.shiftMonth(month, +b.dataset.by); render(true); },
  'pick-month': b => { month = b.dataset.month; render(true); },
  quick: b => {
    const q = core.quickAdds(state, core.localDate())[+b.dataset.v]; if (!q || !active().length) return newTx();
    startTx({ category: q.category, note: q.label, amounts: q.amounts, ...(active().some(a => a.id === q.account) ? { account: q.account } : {}) });
    quickSheet();
  },
  'add-day': b => newTx({ date: b.dataset.v }),
  quiet: b => { if (commit({ ...state, quiet: [...state.quiet.slice(-120), b.dataset.v] })) toast('Noted'); },
  details: () => { readDraft(); txSheet(); },
  amount: b => { sheet.querySelector('[name=amount]').value = b.dataset.v; },
  add: () => newTx(), close: () => sheet.close(), paste: () => { readDraft(); pasteSheet(); },
  type: b => { readDraft(); if (draft.type !== b.dataset.v) { draft.type = b.dataset.v; draft.category = ''; } txSheet(); },
  cat: b => { draft.category = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
  buy: b => { buyId = b.dataset.id; tab = 'buy'; render(true); scrollTo(0, 0); },
  'new-buy': () => editBuy(), 'edit-buy': b => editBuy(b.dataset.id), 'pay-buy': b => payBuy(b.dataset.id), 'edit-part': b => editPart(+b.dataset.v),
  hide: b => { const keys = b.matches(':focus-visible'); localStorage.setItem(HIDE_KEY, hidden() ? '0' : '1'); render(); if (keys) $('.hero button[data-act=hide]')?.focus({ preventScroll: true }); /* only for keyboards: after a tap it would draw a ring */ },
  'edit-other': b => editOther(b.dataset.id), another: () => { readDraft(); saveOther(true); },
  'delete-other': b => { if (armed(b, 'Tap again to delete') && setOthers(draft.buy, buyOf(draft.buy).others.filter(o => o.id !== draft.other))) { sheet.close(); toast('Deleted'); } },
  later: b => { pf.later = b.dataset.v === 'yes'; press(b); },
  'delete-buy': b => { if (armed(b, bf.others ? 'Tap again. Only account payments are kept' : 'Tap again. Payments stay in Activity') && commit({ ...state, buys: state.buys.filter(x => x.id !== bf.id), txs: state.txs.map(t => { if (t.buy !== bf.id) return t; const { buy, ...rest } = t; return rest; }) })) { sheet.close(); toast(bf.others ? 'Deleted. Payments from your accounts are still in Activity.' : 'Deleted. The payments are still in Activity.'); } },
  'edit-tx': b => { const t = state.txs.find(x => x.id === b.dataset.id); draft = { to: '', category: '', person: '', owed: false, buy: '', ...t, amount: core.toInput(t.amount) }; txSheet(); },
  'delete-tx': b => { if (armed(b, 'Tap again to delete') && commit({ ...state, txs: state.txs.filter(t => t.id !== draft.id) })) { sheet.close(); toast('Deleted'); } },
  'new-account': () => editAccount(), 'edit-account': b => editAccount(b.dataset.id),
  kind: b => { acct.kind = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
  color: b => { acct.color = +b.dataset.v; press(b); },
  'see-account': b => { filter = b.dataset.id; query = ''; tab = 'activity'; render(true); scrollTo(0, 0); },
  archive: () => { if (!acct.a.archived && state.goals.some(g => g.account === acct.a.id)) return fail('A savings goal uses this account. Change the goal first.'); if (commit({ ...state, accounts: state.accounts.map(a => (a.id === acct.a.id ? { ...a, archived: !a.archived } : a)) })) sheet.close(); },
  'delete-account': b => { if (armed(b, 'Tap again to delete') && commit({ ...state, accounts: state.accounts.filter(a => a.id !== acct.a.id) })) { sheet.close(); toast('Deleted'); } },
  theme: b => setLook({ theme: b.dataset.v }), fabric: b => setLook({ fabric: b.dataset.v }), mode: b => setLook({ mode: b.dataset.v }),
  surprise: () => { const l = surprise(look()); setLook(l); toast(`${THEMES[l.theme].label} ${l.fabric}`); },
  person: b => { personId = b.dataset.id; tab = 'person'; render(true); scrollTo(0, 0); },
  'new-goal': b => editGoal(null, b.dataset.v), 'edit-goal': b => editGoal(b.dataset.id), estimate: () => estimateSheet(),
  'goal-kind': b => { readGoal(); if (gf.v.name.trim() === GOALS[gf.kind][0] || !gf.v.name.trim()) gf.v.name = GOALS[b.dataset.v][0]; gf.kind = b.dataset.v; goalSheet(); },
  'raise-goal': b => { const goals = [...state.goals], i = goals.findIndex(g => g.id === b.dataset.id); if (i < 1) return; [goals[i - 1], goals[i]] = [goals[i], goals[i - 1]]; if (commit({ ...state, goals })) toast(`${goals[i - 1].name} moved up`); },
  'delete-goal': b => { if (armed(b, 'Tap again to delete') && commit({ ...state, goals: state.goals.filter(g => g.id !== gf.g.id) })) { sheet.close(); toast('Goal deleted. The money stays in its account.'); } },
  move: b => { const from = active().filter(a => a.kind !== 'Savings').sort((x, y) => core.balance(state, y) - core.balance(state, x))[0]; if (!from) return toast('Add an everyday account first'); newTx({ type: 'transfer', to: b.dataset.id, account: from.id, amount: core.toInput(+b.dataset.v) }); },
  'new-person': () => editPerson(), 'edit-person': b => editPerson(b.dataset.id),
  'add-for': () => newTx({ person: personId, owed: person(personId).settles }),
  settles: b => { pers.settles = b.dataset.v === 'yes'; press(b); $('#settle-part').hidden = !pers.settles; $('#record-part').hidden = pers.settles; }, side: b => { pers.side = b.dataset.v; press(b); },
  'delete-person': b => { if (armed(b, 'Tap again to delete') && commit({ ...state, people: state.people.filter(p => p.id !== pers.p.id) })) { sheet.close(); toast('Deleted'); } },
  // Plain text, because share sheets accept it more widely than .json.
  backup: () => { if (vault) return backUp(); open(`${title("This backup isn't protected")}<p>Anyone who gets the file, or gets into your Gmail, could read it. Turn on the lock first and every backup is encrypted.</p><button class="btn" data-act="lock-setup">Turn on the lock</button><button class="btn alt" data-act="backup-open">Back up without protection</button>`); },
  'backup-open': () => backUp(), 'update-now': () => updateNow(), 'check-update': () => checkForUpdate(),
  'cloud-setup': () => cloudSheet(),
  'cloud-now': () => once(async () => { changes++; target = state.cloud; await sync(); render(); toast(syncError || 'Saved to Google'); }),
  'cloud-off': b => { if (armed(b, 'Tap again to disconnect')) { const { cloud, ...rest } = state; if (commit(rest)) toast('Disconnected. Backups already in Drive stay there.'); } },
  'copy-script': () => once(async () => { try { await navigator.clipboard.writeText(scriptText); toast('Script copied'); } catch { fail("Couldn't copy. Open the address in step 1 instead."); } }),
  'lock-setup': () => setupSheet(), 'lock-now': () => lock(), 'face-on': () => faceSheet(), 'face-go': () => once(turnOnFace),
  'unlock-face': () => once(async () => { let key = null; try { key = await faceUnlockKey(); } catch { /* cancelled */ } if (key) await unlock(key); else lockError("Face ID didn't unlock Pocket. Try again or use your password."); }),
  'check-face': () => once(async () => { let key = null; try { key = await faceUnlockKey(); } catch { /* cancelled */ } if (key) await passed(key); else fail("Face ID didn't finish. Try again or use your password."); }),
  after: b => once(async () => { const after = +b.dataset.v; await updateVault(async v => ({ ...v, after })); render(); }),
  'face-off': () => checkFirst('Stop using Face ID', async () => { await updateVault(async ({ face, ...v }) => v); render(); sheet.close(); toast('Face ID is off'); }),
  'change-password': () => checkFirst('Change password', () => newPasswordSheet()), 'lock-off': () => checkFirst('Turn off the lock', turnOffLock),
  'cannot-unlock': () => open(`<form data-form="erase">${title("If you can't unlock")}<p>Without Face ID or the password, nobody can read this data, including the app's maker.</p><p>If you have a backup whose password you know, erase Pocket here and restore it. <strong>Erasing can't be undone.</strong></p><label class="f">Type ERASE to continue<input name="word" autocomplete="off" autocapitalize="characters"></label><p class="err" role="alert"></p><button class="btn danger">Erase Pocket on this device</button></form>`),
  csv: b => { if (vault && !armed(b, 'Not encrypted. Tap again to export')) return; saveFile(`pocket-${core.localDate()}.csv`, '\ufeff' + core.toCSV(state), 'text/csv'); },
  'save-broken': () => saveFile('pocket-unreadable.json', broken, 'application/json'),
  restore: () => $('#file').click(),
  'confirm-restore': () => once(restoreNow),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b); else if (e.target === sheet) sheet.close(); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  const f = form.dataset.form;
  if (f === 'lock-setup') once(() => setupLock(form));
  if (f === 'cloud') once(() => connectCloud(form));
  if (f === 'open-backup') once(() => openBackup(form));
  if (f === 'unlock') once(async () => { faceAsk?.abort(); const r = await tryPassword(form.elements.password.value); if (r.key) await unlock(r.key); else { form.elements.password.value = ''; lockError(r.error); } });
  if (f === 'check') once(async () => { const r = await tryPassword(form.elements.password.value); if (r.key) await passed(r.key); else fail(r.error); });
  if (f === 'new-password') once(async () => { const p = newPassword(form); if (!p) return; const key = vkey; await updateVault(v => V.setPassword(v, key, p)); markBackup({ ...backupInfo(), dirty: true }); sheet.close(); toast('Password changed. Make a new backup.'); });
  if (f === 'erase') { if (form.elements.word.value.trim().toUpperCase() !== 'ERASE') return fail('Type ERASE to continue.'); for (const k of [KEY, VAULT_KEY, BACKUP_KEY, TRIES_KEY, LOOK_KEY, HIDE_KEY]) localStorage.removeItem(k); location.reload(); }
  if (form.dataset.form === 'tx') saveTx();
  if (form.dataset.form === 'account') saveAccount(form);
  if (form.dataset.form === 'goal') saveGoal();
  if (f === 'buy') saveBuy();
  if (f === 'part') savePart(form);
  if (form.dataset.form === 'estimate') saveEstimate(form);
  if (form.dataset.form === 'person') savePerson(form);
  if (form.dataset.form === 'paste') {
    const text = form.elements.msg.value.trim(), r = core.parseMessage(text, state.accounts, state.people);
    if (!r.amount) return fail("Couldn't find an amount in that message.");
    if (r.type && r.type !== draft.type) { draft.type = r.type; draft.category = ''; }
    draft.amount = core.toInput(r.amount); if (r.account) draft.account = r.account;
    if (r.person && !draft.person) { draft.person = r.person; draft.owed = person(r.person).settles; }
    txSheet(); fail('Check these details, then save.', true);
  }
});
document.addEventListener('input', e => {
  if (e.target.closest('[data-form=goal]')) { readGoal(); $('#outcome').innerHTML = goalOutcome(); }
  if (e.target.closest('[data-form=buy]')) buyOutcome();
  if (e.target.id === 'q') { query = e.target.value; $('#list').innerHTML = veiled(activityList); } });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'filter') { filter = t.value; $('#list').innerHTML = veiled(activityList); }
  if (t.id === 'file' && t.files[0]) { chooseBackup(t.files[0]); t.value = ''; }
  if (t.id === 'currency') { const c = t.value.trim().toUpperCase(); if (/^[A-Z]{3}$/.test(c)) commit({ ...state, currency: c }); else { t.value = state.currency; toast('Use a 3-letter code, like PKR'); } }
  if (t.name === 'person' && t.closest('[data-form=tx]')) { readDraft(); draft.owed = !!person(draft.person)?.settles; txSheet(); }
  if (t.name === 'buy' && t.closest('[data-form=tx]')) { readDraft(); if (draft.buy && !draft.category) draft.category = 'Installments'; txSheet(); }
  if (t.name === 'owed' && t.closest('[data-form=tx]')) { readDraft(); txSheet(); }
  if (t.name === 'account' && draft?.direct && t.closest('[data-form=tx]')) { readDraft(); quickSheet(); }
  if (t.name === 'account' && draft?.type === 'transfer' && t.closest('[data-form=tx]')) { readDraft(); txSheet(); }
});
addEventListener('storage', e => {
  if (e.key === VAULT_KEY) return location.reload(); // changed in another window
  if (e.key === KEY && !vault) { broken = null; state = core.emptyState(); load(); render(); } });

weave(); load(); render(true);
// Coming back to the app later: refresh the date, the evening check and the current month.
let seenMonth = core.localDate().slice(0, 7);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || sheet.open || locked()) return;
  const now = core.localDate().slice(0, 7);
  if (month === seenMonth) month = now;
  seenMonth = now; render();
});
offerFace();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { registration = r; }).catch(() => {});
