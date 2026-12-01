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
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9L3.5 9.7l5.9-.8z"/>',
  doc: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  key: '<circle cx="8" cy="15" r="3.5"/><path d="M10.5 12.5L19 4M16 7l2.5 2.5"/>',
  send: '<path d="M5 12l14-7-5 14-2.5-5.5z"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4"/>',
  chat: '<path d="M4 5h16v11H8l-4 4z"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/>',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ico');
  s.innerHTML = ICONS[name];
  return s;
}

// Выбор нескольких значений (set меняется на месте), min — сколько значений нужно оставить.
export function multi(options, set, min = 0) {
  const box = h('div', { class: 'chips' });
  const draw = () => box.replaceChildren(...options.map(([v, label]) => h('button', { type: 'button', class: 'chip' + (set.has(v) ? ' on' : ''), onClick: () => {
    if (set.has(v)) { if (set.size > min) set.delete(v); } else set.add(v);
    draw();
  } }, label)));
  draw();
  return box;
}
// Выбор одного значения; get() возвращает текущее.
export function single(options, value) {
  let cur = value;
  const box = h('div', { class: 'chips' });
  const draw = () => box.replaceChildren(...options.map(([v, label]) => h('button', { type: 'button', class: 'chip' + (v === cur ? ' on' : ''), onClick: () => { cur = v; draw(); } }, label)));
  draw();
  return Object.assign(box, { get: () => cur });
}

// Колокольчик уведомлений в шапке экрана, со счётчиком непрочитанных.
export function bellLink(count) {
  return h('a', { class: 'bell', href: '#/notifications', 'aria-label': t('notifications_title') }, icon('bell'), count > 0 && h('span', { class: 'dotn' }, count > 9 ? '9+' : count));
}
