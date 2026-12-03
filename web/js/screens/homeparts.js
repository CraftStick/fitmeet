// Общие куски главного экрана для всех ролей.
import { t, locale } from '../i18n.js';
import { h, icon, bellLink, parseDt, fmtTime, fmtDate } from '../ui.js';
import { state } from '../state.js';

export const sameDay = (a, b) => a.toDateString() === b.toDateString();
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const mondayOf = (d) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const inThisWeek = (s) => { const d = parseDt(s.starts_at), mon = mondayOf(new Date()); return d >= mon && d < new Date(mon.getTime() + 7 * 864e5); };
export const upcoming = (list) => list.filter((s) => s.status === 'confirmed' && parseDt(s.starts_at) >= Date.now() - 36e5).sort((a, b) => parseDt(a.starts_at) - parseDt(b.starts_at));

export function whenText(s) {
  const d = parseDt(s.starts_at), now = new Date(), tomorrow = new Date(now.getTime() + 864e5);
  const time = fmtTime(s.starts_at);
  if (sameDay(d, now)) return `${t('cal_today')} ${t('st_at')} ${time}`;
  if (sameDay(d, tomorrow)) return `${t('h_tomorrow')} ${t('st_at')} ${time}`;
  return `${fmtDate(s.starts_at)}, ${time}`;
}
function countdown(s) {
  const mins = Math.round((parseDt(s.starts_at) - Date.now()) / 60000);
  if (mins <= 0) return t('h_now');
  if (mins < 60) return t('h_in_min').replace('{n}', mins);
  if (mins < 48 * 60) return t('h_in_hours').replace('{n}', Math.floor(mins / 60)).replace('{m}', mins % 60);
  return t('h_in_days').replace('{n}', Math.round(mins / 1440));
}
const greeting = () => { const hr = new Date().getHours(); return t(hr < 5 ? 'h_night' : hr < 12 ? 'h_morning' : hr < 18 ? 'h_day' : 'h_evening'); };

export function header() {
  const name = (state.me.name || '').split(/\s+/)[0];
  return h('div', { class: 'row between homehead' },
    h('div', null, h('div', { class: 'hello muted' }, new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())), h('h1', { class: 'hi' }, `${greeting()}${name ? ', ' + name : ''}`)),
    bellLink(state.unread));
}

export function nextCard(next, title, meta, empty) {
  if (!next) return h('div', { class: 'hero nextcard empty' }, h('div', { class: 'nexttitle' }, empty.title), h('div', { class: 'nextmeta', style: 'margin-bottom:14px' }, empty.text),
    h('a', { class: 'btn', href: empty.href, style: 'text-decoration:none;display:block;text-align:center' }, empty.button));
  return h('a', { class: 'hero nextcard', href: '#/request/' + next.request_id },
    h('div', { class: 'row between' }, h('span', { class: 'chipdark' }, title), h('span', { class: 'chipdark lime' }, countdown(next))),
    h('div', { class: 'nexttitle' }, t('sport_' + next.sport)),
    h('div', { class: 'nextwhen' }, whenText(next)),
    h('div', { class: 'nextmeta' }, [...meta, `${next.duration_min} ${t('min')}`].filter(Boolean).join(' · ')));
}

export function waitCard(waiting, who) {
  if (!waiting.length) return null;
  return h('div', { class: 'card waitcard' },
    h('div', { class: 'row between' }, h('div', { class: 'title' }, t('waiting_you').replace('{n}', waiting.length)), h('a', { href: '#/requests', class: 'small link' }, t('h_all_requests'))),
    waiting.slice(0, 3).map((r) => h('a', { class: 'waitrow', href: '#/request/' + r.id },
      h('div', { class: 'grow' }, h('div', { class: 'b' }, t('sport_' + r.sport)), h('div', { class: 'muted small' }, who(r))),
      h('span', { class: 'badge lime' }, t('your_turn')), h('span', { class: 'chev' }, icon('chevron')))));
}

export function weekCard(title, sessions, footer) {
  const now = new Date(), mon = mondayOf(now);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  return h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('div', { class: 'title' }, title), h('a', { href: '#/schedule', class: 'small link' }, t('h_calendar'))),
    h('div', { class: 'weekstrip' }, days.map((d) => {
      const n = sessions.filter((s) => s.status !== 'cancelled' && sameDay(parseDt(s.starts_at), d)).length;
      return h('a', { class: 'wday' + (sameDay(d, now) ? ' today' : '') + (n ? ' has' : ''), href: `#/schedule/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` },
        h('span', { class: 'wkn' }, new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(d)), h('span', { class: 'wkd' }, String(d.getDate())), h('i', { class: 'wdot' + (n ? ' on' : '') }));
    })),
    footer);
}

export const quick = (items) => h('div', { class: 'quick' }, items.map(([href, ic, label, badge]) => h('a', { class: 'qbtn', href }, h('span', { class: 'ibox' }, icon(ic)), h('span', null, label), badge ? h('span', { class: 'cnt' }, badge) : null)));
export const section = (title, more, moreText, body) => h('div', null, h('div', { class: 'row between sect' }, h('h2', null, title), more && h('a', { href: more, class: 'small link' }, moreText || t('h_all'))), body);
