// Главная: ближайшее занятие, что ждёт ответа, неделя с целью, быстрые действия, рекомендации рядом, совет дня.
import { coverEl } from '../cover.js';
import { get } from '../api.js';
import { t, locale } from '../i18n.js';
import { h, icon, money, bellLink, initials, avatarEl, ratingEl, parseDt, fmtTime, fmtDate } from '../ui.js';
import { state, hasRole, getLoc } from '../state.js';
import { needsMe, partyOf } from './requests.js';

const WEEK_GOAL = 3;
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const mondayOf = (d) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

function whenText(s) {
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
const tipOfDay = () => { const d = new Date(), n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); return t('tip_' + (n % 14)); };

export async function home() {
  const loc = getLoc(), me = state.me;
  const roles = ['athlete', ...(hasRole('trainer') ? ['trainer'] : []), ...(hasRole('venue') ? ['venue'] : [])];
  const [sched, reqLists, trainers, venues] = await Promise.all([
    get('/schedule').catch(() => []),
    Promise.all(roles.map(async (r) => [r, await get('/requests', { role: r }).catch(() => [])])),
    get('/trainers', { lat: loc.lat, lon: loc.lon, radius_km: 25, for_gender: me.gender || undefined }).catch(() => []),
    get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 25, free: true, limit: 6 }).catch(() => []),
  ]);
  const now = new Date();
  const live = sched.filter((s) => s.status !== 'cancelled');
  const upcoming = live.filter((s) => s.status === 'confirmed' && parseDt(s.starts_at) >= now - 36e5).sort((a, b) => parseDt(a.starts_at) - parseDt(b.starts_at));
  const next = upcoming[0];
  const waiting = reqLists.flatMap(([role, rs]) => rs.filter((r) => needsMe(r, partyOf(r, role))).map((r) => ({ r, party: partyOf(r, role) })));
  const other = (r, party) => (party === 'athlete' ? [r.trainer_name, r.venue_name].filter(Boolean).join(' · ') : party === 'trainer' ? r.athlete_name : `${r.athlete_name} · ${r.trainer_name}`);

  // --- шапка
  const name = (me.name || '').split(/\s+/)[0];
  const head = h('div', { class: 'row between homehead' },
    h('div', null, h('div', { class: 'hello muted' }, new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(now)), h('h1', { class: 'hi' }, `${greeting()}${name ? ', ' + name : ''}`)),
    bellLink(state.unread));

  // --- ближайшее занятие
  const nextCard = next
    ? h('a', { class: 'hero nextcard', href: '#/request/' + next.request_id },
      h('div', { class: 'row between' }, h('span', { class: 'chipdark' }, t('h_next')), h('span', { class: 'chipdark lime' }, countdown(next))),
      h('div', { class: 'nexttitle' }, t('sport_' + next.sport)),
      h('div', { class: 'nextwhen' }, whenText(next)),
      h('div', { class: 'nextmeta' }, [next.my_party === 'athlete' ? next.trainer_name : next.athlete_name, next.venue_name].filter(Boolean).join(' · ') + ` · ${next.duration_min} ${t('min')}`))
    : h('div', { class: 'hero nextcard empty' },
      h('div', { class: 'nexttitle' }, t('h_none_title')), h('div', { class: 'nextmeta', style: 'margin-bottom:14px' }, t('h_none_text')),
      h('a', { class: 'btn', href: '#/search/trainers', style: 'text-decoration:none;display:block;text-align:center' }, t('h_find_trainer')));

  // --- ждут ответа
  const waitCard = waiting.length ? h('div', { class: 'card waitcard' },
    h('div', { class: 'row between' }, h('div', { class: 'title' }, t('waiting_you').replace('{n}', waiting.length)), h('a', { href: '#/requests', class: 'small link' }, t('h_all_requests'))),
    waiting.slice(0, 2).map(({ r, party }) => h('a', { class: 'waitrow', href: '#/request/' + r.id },
      h('div', { class: 'grow' }, h('div', { class: 'b' }, t('sport_' + r.sport)), h('div', { class: 'muted small' }, other(r, party))),
      h('span', { class: 'badge lime' }, t('your_turn')), h('span', { class: 'chev' }, icon('chevron'))))) : null;

  // --- неделя и цель
  const mon = mondayOf(now);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const inWeek = live.filter((s) => { const d = parseDt(s.starts_at); return d >= mon && d < new Date(mon.getTime() + 7 * 864e5); });
  const count = inWeek.filter((s) => s.status === 'confirmed' || s.status === 'done').length;
  const pct = Math.min(100, Math.round((count / WEEK_GOAL) * 100));
  const weekCard = h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('div', { class: 'title' }, t('h_week')), h('a', { href: '#/schedule', class: 'small link' }, t('h_calendar'))),
    h('div', { class: 'weekstrip' }, days.map((d) => {
      const n = inWeek.filter((s) => sameDay(parseDt(s.starts_at), d)).length;
      return h('a', { class: 'wday' + (sameDay(d, now) ? ' today' : '') + (n ? ' has' : ''), href: `#/schedule/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` },
        h('span', { class: 'wkn' }, new Intl.DateTimeFormat(locale(), { weekday: 'short' }).format(d)), h('span', { class: 'wkd' }, String(d.getDate())), h('i', { class: 'wdot' + (n ? ' on' : '') }));
    })),
    // цель на неделю — для тех, кто занимается сам, а не для тренера или владельца площадки
    roles.length > 1 ? null : h('div', { class: 'goal' }, h('div', { class: 'row between small' }, h('span', null, icon('bolt'), t('h_goal').replace('{g}', WEEK_GOAL)), h('b', null, `${Math.min(count, WEEK_GOAL)}/${WEEK_GOAL}`)),
      h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })),
      h('div', { class: 'muted small' }, count >= WEEK_GOAL ? t('h_goal_done') : t('h_goal_left').replace('{n}', WEEK_GOAL - count))));

  // --- быстрые действия
  const quick = h('div', { class: 'quick' }, [
    ['#/search/trainers', 'dumbbell', t('h_q_trainers')], ['#/search/venues', 'building', t('h_q_venues')], ['#/search/map', 'map', t('h_q_map')], ['#/requests', 'doc', t('h_q_requests'), waiting.length],
  ].map(([href, ic, label, badge]) => h('a', { class: 'qbtn', href }, h('span', { class: 'ibox' }, icon(ic)), h('span', null, label), badge ? h('span', { class: 'cnt' }, badge) : null)));

  // --- рядом с вами
  const near = (title, rows, cardFn, more) => rows.length ? h('div', null, h('div', { class: 'row between sect' }, h('h2', null, title), h('a', { href: more, class: 'small link' }, t('h_all'))), h('div', { class: 'hscroll' }, rows.slice(0, 6).map(cardFn))) : null;
  const trainerCard = (x) => h('a', { class: 'mini', href: '#/trainer/' + x.id }, avatarEl(x.name, x.id, x.avatar_v), h('div', { class: 'b clip' }, x.name),
    h('div', { class: 'muted small clip' }, x.sports.slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), h('div', { class: 'row between' }, h('span', { class: 'price small' }, money(x.price_cents, x.currency)), ratingEl(x, 'tiny')));
  const venueCard = (v) => h('a', { class: 'mini', href: '#/venue/' + v.id }, coverEl(v, 'top'), h('div', { class: 'b clip' }, v.name),
    h('div', { class: 'muted small clip' }, (v.sports || []).slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), ratingEl(v, 'tiny'), h('div', { class: 'small' }, v.distance_km != null ? `${t('from_you')} ${v.distance_km < 10 ? v.distance_km.toFixed(1) : Math.round(v.distance_km)} ${t('km')}` : ''));

  // --- совет дня
  const tip = h('div', { class: 'card tipcard' }, h('span', { class: 'ibox' }, icon('bolt')), h('div', null, h('div', { class: 'small muted' }, t('h_tip')), h('div', { class: 'tiptext' }, tipOfDay())));

  return h('div', { class: 'home' }, head, nextCard, waitCard, weekCard, quick,
    near(t('h_near_trainers'), trainers, trainerCard, '#/search/trainers'), near(t('h_near_free'), venues, venueCard, '#/search/venues'), tip);
}
