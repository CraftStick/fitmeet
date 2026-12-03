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
// Валюта показа: выбирается в профиле (хранится на устройстве). Цены в базе в EUR, курсы условные (с сервера).
export const CURRENCIES = ['EUR', 'USD', 'RUB'];
export const fx = { rates: { EUR: 1, USD: 1.1, RUB: 100 } };
export const getCurrency = () => (CURRENCIES.includes(localStorage.getItem('fm_currency')) ? localStorage.getItem('fm_currency') : 'EUR');
export const setCurrency = (c) => localStorage.setItem('fm_currency', c);
export const curSymbol = (c = getCurrency()) => ({ EUR: '€', USD: '$', RUB: '₽' }[c] || c);
// «цена в базе (центы, валюта cur)» <-> «сумма в выбранной валюте»
export const toShown = (cents, cur = 'EUR') => (cents / 100 / (fx.rates[cur] || 1)) * fx.rates[getCurrency()];
export const fromShown = (amount) => Math.round((amount / fx.rates[getCurrency()]) * 100);
const format = (v, digits) => new Intl.NumberFormat(locale(), { style: 'currency', currency: getCurrency(), minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
export const money = (cents, cur = 'EUR') => {
  if (cents === 0) return t('free');
  const v = toShown(cents, cur);
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: getCurrency(), maximumFractionDigits: v >= 10 || getCurrency() === 'RUB' ? 0 : 2 }).format(v);
};
// Деньги в кошельке: без округления до целых, а ноль это «0 €», а не «Бесплатно»
export const cash = (cents, cur = 'EUR') => {
  const v = Math.round(toShown(cents, cur) * 100) / 100;
  return format(v, Number.isInteger(v) ? 0 : 2);
};
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const toMin = (s) => { const [a, b] = s.split(':').map(Number); return a * 60 + b; };
export const initials = (n) => (n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export const STATUS_KIND = { confirmed: 'ok', done: 'ok', sent: 'warn', trainer_agreed: 'warn', venue_agreed: 'warn', counter: 'warn', declined: 'bad', cancelled: 'bad', expired: 'bad', published: 'ok', pending: 'warn', rejected: 'bad' };
export const statusBadge = (s) => h('span', { class: 'badge ' + (STATUS_KIND[s] || '') }, t('st_' + s));

export const field = (label, input) => h('label', { class: 'f' }, label, input);
export const empty = (title, text) => h('div', { class: 'empty' }, h('b', null, title), text || '');
// «Назад» возвращает туда, откуда пришли (по истории экранов приложения); если пришли по прямой ссылке — на запасной экран.
const canGoBack = () => (window.__fmDepth ? window.__fmDepth() > 1 : history.length > 1);
export const back = (href) => h('button', { class: 'back', 'aria-label': t('back'), onClick: () => (canGoBack() ? history.back() : (location.hash = href || '#/home')) }, icon('arrowleft'));
// Переход без записи в историю: после сохранения формы «назад» не должен возвращать в эту же форму.
export const goReplace = (hash) => { window.dispatchEvent(new Event('fm:replace')); location.replace(hash); };
export const topbar = (title, backHref, extra) => h('div', { class: 'topbar' }, backHref !== false && back(backHref), h('h1', null, title), extra);

export function chips(options, current, onPick) {
  return h('div', { class: 'chips' }, options.map(([val, label]) => h('button', { class: 'chip' + (val === current ? ' on' : ''), onClick: () => onPick(val) }, label)));
}
export function seg(options, current, onPick) {
  return h('div', { class: 'seg' }, options.map(([val, label]) => h('button', { class: val === current ? 'on' : '', onClick: () => onPick(val) }, label)));
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  expand: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17M16 14.5h1.5"/>',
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
  arrowleft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  dots: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>',
  pushpin: '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 14v7"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  building: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/><path d="M3 20h18"/>',
  tree: '<path d="M12 21v-6"/><path d="M12 15c-3.3 0-6-2.4-6-5.5C6 6.5 8.7 4 12 4s6 2.5 6 5.5c0 3.1-2.7 5.5-6 5.5z"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  bolt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5v.01"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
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

// Выпадающий список-«карусель»: одно поле, внутри вертикальный список.
// multi: value — Set (меняется на месте), min — минимум выбранных. single: value — строка. get() — текущее значение.
export function dropdown(options, value, { multi = false, min = 0, anyLabel = '', placeholder = '', onPick } = {}) {
  let cur = value;
  const full = () => multi && anyLabel && options.every(([v]) => cur.has(v));
  const text = () => (multi ? (full() ? anyLabel : options.filter(([v]) => cur.has(v)).map(([, l]) => l).join(', ')) : (options.find(([v]) => v === cur) || ['', ''])[1]);
  const label = h('span', { class: 'ddtext' }, text() || placeholder);
  const btn = h('button', { type: 'button', class: 'dd' }, label, h('span', { class: 'caret' }, '▾'));
  const list = h('div', { class: 'combolist', hidden: true });
  const row = (key, l, on, fn) => h('button', { type: 'button', class: 'opt' + (on ? ' on' : ''), onMousedown: (e) => { e.preventDefault(); fn(); } }, multi && on ? '✓  ' + l : l);
  const draw = () => {
    label.textContent = text() || placeholder;
    label.classList.toggle('ph', !text());
    const rows = [];
    if (multi && anyLabel) rows.push(row('*', anyLabel, full(), () => { options.forEach(([v]) => cur.add(v)); draw(); }));
    options.forEach(([v, l]) => {
      const on = multi ? cur.has(v) && !full() : v === cur;
      rows.push(row(v, l, on, () => {
        if (!multi) { const changed = v !== cur; cur = v; draw(); list.hidden = true; btn.blur(); if (changed) onPick?.(v); return; }
        if (full()) { cur.clear(); cur.add(v); } else if (cur.has(v)) { if (cur.size > min) cur.delete(v); } else cur.add(v);
        draw();
      }));
    });
    list.replaceChildren(...rows);
  };
  btn.addEventListener('focus', () => { draw(); list.hidden = false; });
  btn.addEventListener('blur', () => { list.hidden = true; });
  btn.addEventListener('mousedown', (e) => { if (document.activeElement === btn) { e.preventDefault(); list.hidden = !list.hidden; } });
  draw();
  return Object.assign(h('div', { class: 'combo' }, btn, list), { get: () => cur });
}

// Поле с вводом и подсказками для выбора одного значения (вид спорта в поиске).
// options: [[ключ, подпись]]; '' — «все». Печатаете — список сужается; get() — текущий ключ.
export function searchSelect(options, value, { allLabel, onPick }) {
  let cur = value || '';
  const labelOf = (k) => (k ? (options.find(([v]) => v === k) || ['', ''])[1] : allLabel);
  const input = h('input', { type: 'text', autocomplete: 'off', class: 'sportsel', 'aria-label': allLabel });
  const list = h('div', { class: 'combolist', hidden: true });
  const show = (q) => {
    const f = (q || '').trim().toLowerCase();
    const rows = [['', allLabel], ...options].filter(([v, l]) => !f || (v !== '' && l.toLowerCase().includes(f)));
    list.replaceChildren(...(rows.length ? rows.map(([v, l]) => h('button', { type: 'button', class: 'opt' + (v === cur ? ' on' : ''), onMousedown: (e) => { e.preventDefault(); pick(v); } }, l)) : [h('div', { class: 'muted small', style: 'padding:10px 14px' }, t('sport_none'))]));
    list.hidden = false;
    const on = list.querySelector('.on');
    if (on && !f) list.scrollTop = Math.max(0, on.offsetTop - 60);
  };
  const pick = (v) => { cur = v; input.value = labelOf(v); list.hidden = true; input.blur(); onPick(v); };
  input.value = labelOf(cur);
  input.addEventListener('focus', () => { input.placeholder = labelOf(cur); input.value = ''; show(''); });
  input.addEventListener('input', () => show(input.value));
  input.addEventListener('blur', () => { list.hidden = true; input.value = labelOf(cur); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const first = list.querySelector('.opt'); const f = input.value.trim(); if (f && first) first.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); else input.blur(); }
  });
  return Object.assign(h('div', { class: 'combo', style: 'margin-bottom:0' }, input, list), { get: () => cur });
}

// Опыт тренера: months -> текст. 0 = менее 3 мес.
export function expText(m) {
  m = m || 0;
  if (m < 3) return t('exp_lt3');
  if (m < 6) return t('exp_3_6');
  if (m < 12) return t('exp_6_12');
  const n = Math.floor(m / 12), l = locale();
  if (n > 10) return t('exp_gt10');
  if (l === 'ru') return `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет'}`;
  if (l === 'de') return `${n} ${n === 1 ? 'Jahr' : 'Jahre'}`;
  return `${n} ${n === 1 ? 'year' : 'years'}`;
}
// Выбор опыта: поле ввода + прокручиваемый список (сверху вниз). get() — месяцы.
export function expPicker(months) {
  let cur = months || 0;
  const opts = [0, 3, 6, ...Array.from({ length: 11 }, (_, i) => (i + 1) * 12)]; // 1..10 лет и «более 10»
  const input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: t('exp_ph'), style: 'margin-top:0' });
  const list = h('div', { class: 'combolist', hidden: true });
  const show = (filter) => {
    const f = (filter || '').replace(/\D/g, '');
    const rows = opts.filter((m) => !f || (m >= 12 && (m / 12 > 10 ? +f > 10 : String(m / 12).startsWith(f))));
    list.replaceChildren(...(rows.length ? rows.map((m) => h('button', { type: 'button', class: 'opt' + (m === cur ? ' on' : ''), onMousedown: (e) => { e.preventDefault(); pick(m); } }, expText(m))) : [h('div', { class: 'muted small', style: 'padding:10px 14px' }, t('exp_max'))]));
    list.hidden = false;
    const on = list.querySelector('.on');
    if (on && !f) list.scrollTop = on.offsetTop - 60;
  };
  const pick = (m) => { cur = m; input.value = expText(m); list.hidden = true; input.blur(); };
  input.value = expText(cur);
  input.addEventListener('focus', () => { input.placeholder = expText(cur); input.value = ''; show(); });
  input.addEventListener('input', () => {
    const d = input.value.replace(/\D/g, '').slice(0, 2);
    input.value = d;
    if (d !== '') { const y = Math.min(11, +d); cur = y * 12; }
    show(input.value);
  });
  input.addEventListener('blur', () => { list.hidden = true; input.value = expText(cur); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
  return Object.assign(h('div', { class: 'combo' }, input, list), { get: () => cur });
}

// Окно выбора снизу: actions = [{label, danger, run}]. Закрывается по фону, по «Отмена» и после выбора.
export function sheet(title, actions) {
  const close = () => back.remove();
  const back = h('div', { class: 'sheetback', onClick: (e) => { if (e.target === back) close(); } },
    h('div', { class: 'sheet', role: 'dialog' },
      title && h('div', { class: 'sheettitle' }, title),
      actions.map((a) => h('button', { type: 'button', class: 'sheetbtn' + (a.danger ? ' danger' : ''), onClick: async () => { close(); await a.run(); } }, a.label)),
      h('button', { type: 'button', class: 'sheetbtn cancel', onClick: close }, t('cancel'))));
  document.body.append(back);
}

// Заглушки вместо «…» пока грузится список.
export const skeleton = (n = 3) => Array.from({ length: n }, () => h('div', { class: 'card skelcard' }, h('div', { class: 'row' }, h('div', { class: 'skel circle' }), h('div', { class: 'grow' }, h('div', { class: 'skel line w60' }), h('div', { class: 'skel line w40' })))));

// Окно с пояснением снизу: заголовок, текст и кнопка «Понятно».
export function infoSheet(title, text) {
  const close = () => back.remove();
  const back = h('div', { class: 'sheetback', onClick: (e) => { if (e.target === back) close(); } },
    h('div', { class: 'sheet', role: 'dialog' }, h('div', { class: 'sheettitle' }, title), h('p', { class: 'sheettext' }, text),
      h('button', { type: 'button', class: 'sheetbtn', onClick: close }, t('got_it'))));
  document.body.append(back);
}

// Аватарка: инициалы, а если у человека есть своё фото (версия v) — фото поверх них.
export function avatarEl(name, userId, v, cls = '', style = '') {
  const el = h('div', { class: ('avatar ' + cls).trim(), style: style || undefined }, initials(name));
  if (v) {
    const img = h('img', { class: 'avatar-img', src: `/api/v1/users/${userId}/avatar?v=${v}`, alt: '', loading: 'lazy', draggable: 'false' });
    img.addEventListener('error', () => img.remove()); // не загрузилось: остаются инициалы
    el.append(img);
  }
  return el;
}
// Фото -> квадрат по центру, size x size, JPEG не тяжелее ~350 КБ.
export async function squareJpeg(file, size = 512) {
  if (!/^image\//.test(file.type)) throw new Error(t('photo_bad'));
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error(t('photo_bad')); });
  const side = Math.min(bmp.width, bmp.height);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  for (const q of [0.88, 0.78, 0.68, 0.55]) {
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 350000) return blob;
  }
  throw new Error(t('photo_big'));
}

// «★ 4,8 · 5» по опубликованным отзывам; без отзывов ничего не показываем.
export function ratingEl(x, cls = '') {
  if (!x.reviews_count) return null;
  return h('span', { class: ('rating ' + cls).trim() }, h('i', null, '★'), ' ' + x.rating.toLocaleString(locale(), { minimumFractionDigits: 1 }), h('em', null, ' · ' + x.reviews_count));
}

// Колокольчик уведомлений в шапке экрана, со счётчиком непрочитанных.
export function bellLink(count) {
  return h('a', { class: 'bell', href: '#/notifications', 'aria-label': t('notifications_title') }, icon('bell'), count > 0 && h('span', { class: 'dotn' }, count > 9 ? '9+' : count));
}
