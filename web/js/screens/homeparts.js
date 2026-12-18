// Общие куски главного экрана для всех ролей.
import { t, locale } from '../i18n.js';
import { h, icon, bellLink, avatarEl, parseDt, fmtTime } from '../ui.js';
import { state } from '../state.js';

export const sameDay = (a, b) => a.toDateString() === b.toDateString();
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const mondayOf = (d) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const inThisWeek = (s) => { const d = parseDt(s.starts_at), mon = mondayOf(new Date()); return d >= mon && d < new Date(mon.getTime() + 7 * 864e5); };
export const upcoming = (list) => list.filter((s) => s.status === 'confirmed' && parseDt(s.starts_at).getTime() + s.duration_min * 60000 > Date.now()).sort((a, b) => parseDt(a.starts_at) - parseDt(b.starts_at));

function countdown(s) {
  const mins = Math.round((parseDt(s.starts_at) - Date.now()) / 60000);
  if (mins <= 0) return t('h_now');
  if (mins < 60) return t('h_in_min').replace('{n}', mins);
  if (mins < 24 * 60) return t('h_in_hours').replace('{n}', Math.floor(mins / 60)).replace('{m}', mins % 60);
  // от суток и больше считаем дни по календарю: послезавтра это «через 2 дн.», сколько бы часов ни оставалось
  return t('h_in_days').replace('{n}', Math.round((startOfDay(parseDt(s.starts_at)) - startOfDay(new Date())) / 864e5));
}
const greeting = () => { const hr = new Date().getHours(); return t(hr < 5 ? 'h_night' : hr < 12 ? 'h_morning' : hr < 18 ? 'h_day' : 'h_evening'); };

export function header() {
  const me = state.me, name = (me.name || '').split(/\s+/)[0];
  return h('header', { class: 'homehead' },
    h('div', { class: 'grow' }, h('div', { class: 'today clip' }, greeting()), h('h1', { class: 'hi clip' }, name || 'FitMeet')),
    h('a', { class: 'me', href: '#/profile', 'aria-label': t('nav_profile') }, avatarEl(me.name, me.id, me.avatar_v)),
    bellLink(state.unread));
}

export function banner({ title, text, href, action, faces = [], more = 0 }) {
  return h('a', { class: 'banner', href }, h('div', { class: 'btitle' }, title), h('div', { class: 'bsub' }, text),
    action && h('span', { class: 'bpill' }, action, icon('chevron')),
    faces.length > 0 && h('div', { class: 'stack' }, faces.map((f) => avatarEl(f.name, f.id, f.avatar_v)), more > 0 && h('span', { class: 'more' }, '+' + more)));
}

// Полоска текущей недели: точка над днём, в котором есть занятия.
export function dayStrip(sessions) {
  const now = new Date(), mon = mondayOf(now);
  const dayName = new Intl.DateTimeFormat(locale(), { weekday: 'short' });
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const dateName = new Intl.DateTimeFormat(locale(), { weekday: 'long', month: 'long', day: 'numeric' });
  return h('section', { class: 'week-strip', 'aria-label': t('h_week') },
    h('div', { class: 'row between week-head' }, h('h2', null, t('h_week')), h('a', { class: 'small link', href: '#/schedule' }, t('h_calendar'))),
    h('div', { class: 'days' }, days.map((d) => {
      const n = sessions.filter((s) => s.status !== 'cancelled' && sameDay(parseDt(s.starts_at), d)).length;
      const today = sameDay(d, now);
      const label = dateName.format(d) + (n ? `, ${t('h_week_sessions').replace('{n}', n)}` : '');
      return h('a', { class: today ? 'today' : '', 'aria-label': label, 'aria-current': today ? 'date' : undefined,
        href: `#/schedule/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` },
      h('span', null, dayName.format(d)), h('b', null, String(d.getDate())), h('i', { class: n ? 'on' : '' }));
    })));
}

const shortDate = (s) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }).format(parseDt(s.starts_at));
const timeRange = (s) => `${fmtTime(s.starts_at)}–${fmtTime(new Date(parseDt(s.starts_at).getTime() + s.duration_min * 6e4).toISOString().slice(0, 19))}`;

function sessionTile(cls, s, o) {
  return h('a', { class: 'tile ' + cls, href: '#/request/' + s.request_id },
    h('span', { class: 'tag' }, countdown(s)), h('div', { class: 'tname' }, t('sport_' + s.sport)),
    h('div', { class: 'tline' }, shortDate(s)), h('div', { class: 'tline' }, timeRange(s)), h('div', { class: 'tline clip' }, o.place(s) || ''),
    cls === 'main' ? h('div', { class: 'who' }, avatarEl(o.person(s).name, o.person(s).id, o.person(s).avatar_v), h('div', { class: 'grow' }, h('small', null, o.role), h('b', null, o.person(s).name))) : null);
}
const emptyTile = (cls, e) => h('a', { class: 'tile ' + cls, href: e.href }, h('div', { class: 'tname' }, e.title), h('div', { class: 'tline' }, e.text), h('span', { class: 'go' }, e.button));

// Две ближайшие тренировки плитками, под ними быстрые переходы.
export function planGrid(sessions, o) {
  const [a, b] = upcoming(sessions);
  return h('div', null, section(t('h_plan'), null, null, h('div', { class: a ? 'plan' : 'plan plan-empty' },
    a ? sessionTile('main', a, o) : emptyTile('main', o.empty),
    b ? sessionTile('second', b, o) : emptyTile('second', o.spare),
    h('div', { class: 'tile links' }, o.links.map(([href, ic, label, badge]) => h('a', { class: 'quick', href, 'aria-label': label, title: label },
      h('span', { class: 'round' }, icon(ic), badge ? h('span', { class: 'cnt' }, badge) : null),
      h('span', { class: 'qlabel' }, label)))))));
}

export function waitCard(waiting, who) {
  if (!waiting.length) return null;
  return h('div', { class: 'card waitcard' },
    h('div', { class: 'row between' }, h('div', { class: 'title' }, t('waiting_you').replace('{n}', waiting.length)), h('a', { href: '#/requests', class: 'small link' }, t('h_all_requests'))),
    waiting.slice(0, 3).map((r) => h('a', { class: 'waitrow', href: '#/request/' + r.id },
      h('div', { class: 'grow' }, h('div', { class: 'b' }, t('sport_' + r.sport)), h('div', { class: 'muted small' }, who(r))),
      h('span', { class: 'badge lime' }, t('your_turn')), h('span', { class: 'chev' }, icon('chevron')))));
}

export const section = (title, more, moreText, body) => h('div', null, h('div', { class: 'row between sect' }, h('h2', null, title), more && h('a', { href: more, class: 'small link' }, moreText || t('h_all'))), body);
