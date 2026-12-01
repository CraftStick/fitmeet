import { t, locale } from './i18n.js';

// h('div', {class:'x', onClick:fn}, child, 'text', [children])
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'value') value = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  add(e, kids);
  if (value !== undefined) e.value = value;
  return e;
}
function add(e, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false) continue;
    e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

let toastTimer;
export function toast(msg, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 3200);
}

// Выполняет действие на кнопке: блокирует, показывает ошибку тостом.
export async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); }
  catch (e) { toast(e.message || String(e), true); }
  finally { if (btn) btn.disabled = false; }
}

// ---- время: сервер отдаёт naive UTC ----
export const parseDt = (s) => new Date(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z');
export const fmtDate = (s) => new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(parseDt(s));
export const fmtTime = (s) => new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(parseDt(s));
export const fmtDateTime = (s) => `${fmtDate(s)}, ${fmtTime(s)}`;
export const dayKey = (s) => { const d = parseDt(s); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
export const money = (cents, cur = 'EUR') => (cents === 0 ? t('free') : new Intl.NumberFormat(locale(), { style: 'currency', currency: cur, maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100));
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const toMin = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
export const initials = (n) => (n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export const STATUS_KIND = { confirmed: 'ok', done: 'ok', sent: 'warn', trainer_agreed: 'warn', venue_agreed: 'warn', counter: 'warn', declined: 'bad', cancelled: 'bad', expired: 'bad', published: 'ok', pending: 'warn', rejected: 'bad' };
export const statusBadge = (s) => h('span', { class: 'badge ' + (STATUS_KIND[s] || '') }, t('st_' + s));

export const field = (label, input) => h('label', { class: 'f' }, label, input);
export const empty = (title, text) => h('div', { class: 'empty' }, h('b', null, title), text || '');
export const back = (href) => h('button', { class: 'back', 'aria-label': t('back'), onClick: () => (href ? (location.hash = href) : history.back()) }, '←');
export const topbar = (title, backHref, extra) => h('div', { class: 'topbar' }, backHref !== false && back(backHref), h('h1', null, title), extra);

export function chips(options, current, onPick) {
  return h('div', { class: 'chips' }, options.map(([val, label]) => h('button', { class: 'chip' + (val === current ? ' on' : ''), onClick: () => onPick(val) }, label)));
}
export function seg(options, current, onPick) {
  return h('div', { class: 'seg' }, options.map(([val, label]) => h('button', { class: val === current ? 'on' : '', onClick: () => onPick(val) }, label)));
}

const ICONS = {
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/>',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ico');
  s.innerHTML = ICONS[name];
  return s;
}
