// Графики главной и экрана цели. Все числа считаются из настоящих занятий и платежей пользователя.
import { t } from './i18n.js';
import { h, icon, cash, parseDt } from './ui.js';
import { mondayOf } from './screens/homeparts.js';

export const WEEKS = 8;
export const ended = (s) => s.status === 'done' || (s.status === 'confirmed' && parseDt(s.starts_at).getTime() + s.duration_min * 6e4 < Date.now());

// Сумма value() по последним WEEKS неделям, самая старая первой.
export function byWeek(list, value) {
  const now = mondayOf(new Date()), out = Array(WEEKS).fill(0);
  for (const x of list) {
    const back = Math.round((now - mondayOf(parseDt(x.starts_at))) / (7 * 864e5));
    if (back >= 0 && back < WEEKS) out[WEEKS - 1 - back] += value(x);
  }
  return out;
}

const svg = (box, body) => { const el = h('div', { class: 'plot' }); el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<svg viewBox="${box}" preserveAspectRatio="none" width="100%" height="100%">${body}</svg>`; return el; };

function line(data) {
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [4 + (i * 112) / (data.length - 1), 46 - (v / max) * 38]);
  const d = pts.reduce((p, [x, y], i) => (i ? `${p}C${(pts[i - 1][0] + x) / 2} ${pts[i - 1][1]},${(pts[i - 1][0] + x) / 2} ${y},${x} ${y}` : `M${x} ${y}`), '');
  return svg('0 0 120 52', `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`);
}
function bars(data) {
  const max = Math.max(...data, 1);
  return svg('0 0 120 52', data.map((v, i) => { const hh = Math.max((v / max) * 44, 5); return `<rect x="${6 + i * 14}" y="${50 - hh}" width="7" height="${hh}" rx="3.5" fill="currentColor" opacity="${v ? 1 : 0.4}"/>`; }).join(''));
}

function card(cls, ic, title, chart, value, unit) {
  return h('div', { class: 'metric ' + cls }, h('div', { class: 'mhead' }, h('span', { class: 'mico' }, icon(ic)), h('span', { class: 'clip' }, title)),
    h('div', { class: 'mbody' }, chart, h('div', { class: 'mval' }, h('b', null, value), h('span', null, unit))));
}

// sessions — занятия пользователя; money — [{starts_at, amount_cents}] уже состоявшихся оплат или начислений.
export function metrics(sessions, money, moneyTitle) {
  const past = sessions.filter(ended);
  const count = byWeek(past, () => 1), mins = byWeek(past, (s) => s.duration_min), sums = byWeek(money, (m) => m.amount_cents);
  const total = (a) => a.reduce((x, y) => x + y, 0);
  if (![...count, ...sums].some(Boolean)) return h('p', { class: 'card muted', style: 'margin-top:12px' }, t('stats_empty'));
  const unit = t('st_weeks').replace('{n}', WEEKS);
  return h('div', { class: 'hscroll metrics' },
    card('lemon', 'dumbbell', t('st_sessions'), line(count), String(total(count)), unit),
    card('sky', 'clock', t('st_minutes'), bars(mins), String(total(mins)), unit),
    card('rose', 'wallet', moneyTitle, line(sums), cash(total(sums)), unit));
}

// Полукруг цели: проведено (фиолетовый), запланировано (лимонный), остаток штриховкой.
export function gauge(done, planned, goal) {
  const a = Math.min(done / goal, 1), b = Math.min((done + planned) / goal, 1);
  const pt = (f, r) => { const g = Math.PI * (1 - f); return `${160 + r * Math.cos(g)} ${160 - r * Math.sin(g)}`; };
  const arc = (from, to, fill) => (to > from ? `<path d="M${pt(from, 150)}A150 150 0 0 1 ${pt(to, 150)}L${pt(to, 82)}A82 82 0 0 0 ${pt(from, 82)}Z" fill="${fill}"/>` : '');
  const el = h('div', { class: 'gauge' });
  el.innerHTML = `<svg viewBox="0 0 320 164" width="100%" aria-hidden="true"><defs><pattern id="planned" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="5" height="12" fill="var(--lemon)"/></pattern></defs>${arc(0, 1, 'var(--line)')}${arc(a, b, 'url(#planned)')}${arc(0, a, 'var(--violet)')}</svg>`;
  el.append(h('div', { class: 'gval' }, h('b', null, String(Math.round(a * 100))), h('i', null, '%'), h('span', null, t('st_progress'))));
  return el;
}
