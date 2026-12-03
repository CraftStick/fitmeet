// Главная. У каждой роли своя: спортсмен ищет и занимается, тренер и владелец площадки принимают заявки.
import { coverEl } from '../cover.js';
import { get } from '../api.js';
import { t } from '../i18n.js';
import { h, icon, money, avatarEl, ratingEl, seg } from '../ui.js';
import { state, hasRole, getLoc } from '../state.js';
import { needsMe } from './requests.js';
import { header, nextCard, waitCard, weekCard, quick, section, upcoming, inThisWeek } from './homeparts.js';
import { trainerHome, venueHome } from './homework.js';

const WEEK_GOAL = 3;
const KEY = 'fm_home_role';
const tipOfDay = () => { const d = new Date(), n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); return t('tip_' + (n % 14)); };

export async function home() {
  const roles = [...(hasRole('trainer') ? ['trainer'] : []), ...(hasRole('venue') ? ['venue'] : []), 'athlete'];
  const saved = localStorage.getItem(KEY);
  const role = roles.includes(saved) ? saved : roles[0]; // тренеру и владельцу сначала показываем рабочую главную
  const lists = Object.fromEntries(await Promise.all(roles.map(async (r) => [r, await get('/requests', { role: r }).catch(() => [])])));
  const count = (r) => lists[r].filter((x) => needsMe(x, r)).length;
  const switcher = roles.length > 1 && h('div', { class: 'roleseg' }, seg(roles.map((r) => [r, t('as_' + r) + (r !== role && count(r) ? ` · ${count(r)}` : '')]), role, (r) => { localStorage.setItem(KEY, r); window.dispatchEvent(new Event('fm:rerender')); }));
  const body = role === 'trainer' ? await trainerHome(lists.trainer) : role === 'venue' ? await venueHome(lists.venue) : await athleteHome(lists.athlete);
  return h('div', { class: 'home' }, header(), switcher, body);
}

async function athleteHome(requests) {
  const loc = getLoc(), me = state.me;
  const [all, trainers, venues] = await Promise.all([
    get('/schedule').catch(() => []),
    get('/trainers', { lat: loc.lat, lon: loc.lon, radius_km: 25, for_gender: me.gender || undefined }).catch(() => []),
    get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 25, free: true, limit: 6 }).catch(() => []),
  ]);
  const sched = all.filter((s) => s.my_party === 'athlete');
  const others = trainers.filter((x) => x.id !== me.id);
  const next = upcoming(sched)[0];
  const waiting = requests.filter((r) => needsMe(r, 'athlete'));
  const done = sched.filter((s) => (s.status === 'confirmed' || s.status === 'done') && inThisWeek(s)).length;
  const goal = h('div', { class: 'goal' }, h('div', { class: 'row between small' }, h('span', null, icon('bolt'), t('h_goal').replace('{g}', WEEK_GOAL)), h('b', null, `${Math.min(done, WEEK_GOAL)}/${WEEK_GOAL}`)),
    h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, Math.round((done / WEEK_GOAL) * 100))}%` })),
    h('div', { class: 'muted small' }, done >= WEEK_GOAL ? t('h_goal_done') : t('h_goal_left').replace('{n}', WEEK_GOAL - done)));

  // --- рядом с вами
  const near = (title, rows, cardFn, more) => (rows.length ? section(title, more, null, h('div', { class: 'hscroll' }, rows.slice(0, 6).map(cardFn))) : null);
  const trainerCard = (x) => h('a', { class: 'mini', href: '#/trainer/' + x.id }, avatarEl(x.name, x.id, x.avatar_v), h('div', { class: 'b clip' }, x.name),
    h('div', { class: 'muted small clip' }, x.sports.slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), h('div', { class: 'row between' }, h('span', { class: 'price small' }, money(x.price_cents, x.currency)), ratingEl(x, 'tiny')));
  const venueCard = (v) => h('a', { class: 'mini', href: '#/venue/' + v.id }, coverEl(v, 'top'), h('div', { class: 'b clip' }, v.name),
    h('div', { class: 'muted small clip' }, (v.sports || []).slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), ratingEl(v, 'tiny'), h('div', { class: 'small' }, v.distance_km != null ? `${t('from_you')} ${v.distance_km < 10 ? v.distance_km.toFixed(1) : Math.round(v.distance_km)} ${t('km')}` : ''));

  // --- совет дня
  const tip = h('div', { class: 'card tipcard' }, h('span', { class: 'ibox' }, icon('bolt')), h('div', null, h('div', { class: 'small muted' }, t('h_tip')), h('div', { class: 'tiptext' }, tipOfDay())));

  return [
    nextCard(next, t('h_next'), next ? [next.trainer_name, next.venue_name] : [], { title: t('h_none_title'), text: t('h_none_text'), href: '#/search/trainers', button: t('h_find_trainer') }),
    waitCard(waiting, (r) => [r.trainer_name, r.venue_name].filter(Boolean).join(' · ')),
    weekCard(t('h_week'), sched, goal),
    quick([['#/search/trainers', 'dumbbell', t('h_q_trainers')], ['#/search/venues', 'building', t('h_q_venues')], ['#/search/map', 'map', t('h_q_map')], ['#/requests', 'doc', t('h_q_requests'), waiting.length]]),
    near(t('h_near_trainers'), others, trainerCard, '#/search/trainers'), near(t('h_near_free'), venues, venueCard, '#/search/venues'), tip,
  ];
}
