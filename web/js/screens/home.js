// Главная. У каждой роли своя: спортсмен ищет и занимается, тренер и владелец площадки принимают заявки.
import { coverEl } from '../cover.js';
import { get } from '../api.js';
import { t } from '../i18n.js';
import { h, icon, money, avatarEl, ratingEl, seg } from '../ui.js';
import { state, hasRole, getLoc } from '../state.js';
import { needsMe } from './requests.js';
import { header, banner, dayStrip, planGrid, waitCard, section, upcoming, whenText } from './homeparts.js';
import { WEEK_GOAL, weekProgress, athleteStats } from './goal.js';
import { metrics } from '../charts.js';
import { miniMap } from '../minimap.js';
import { trainerHome, venueHome } from './homework.js';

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
  const [{ sessions: sched, paid }, trainers, venues] = await Promise.all([
    athleteStats(),
    get('/trainers', { lat: loc.lat, lon: loc.lon, radius_km: 25, for_gender: me.gender || undefined }).catch(() => []),
    get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 25, free: true, limit: 6 }).catch(() => []),
  ]);
  const others = trainers.filter((x) => x.id !== me.id);
  const waiting = requests.filter((r) => needsMe(r, 'athlete'));
  const { done, planned } = weekProgress(sched);
  const goal = t('h_progress').replace('{d}', done).replace('{g}', WEEK_GOAL) + (planned ? ' ' + t('h_planned').replace('{n}', planned) : '');
  const next = upcoming(sched)[0];
  const nextPlace = next && venues.find((v) => v.id === next.venue_id);
  const nearest = venues[0];
  const foot = next?.venue_id ? { href: '#/request/' + next.request_id, venue: nextPlace || { sports: [next.sport] }, title: `${t('sport_' + next.sport)} · ${next.venue_name}`, text: whenText(next) }
    : nearest && { href: '#/venue/' + nearest.id, venue: nearest, title: nearest.name, text: (nearest.sports || []).slice(0, 2).map((x) => t('sport_' + x)).join(' · ') };
  const faceOf = (id, name) => ({ id, name, avatar_v: trainers.find((x) => x.id === id)?.avatar_v });

  // --- рядом с вами
  const near = (title, rows, cardFn, more) => (rows.length ? section(title, more, null, h('div', { class: 'hscroll' }, rows.slice(0, 6).map(cardFn))) : null);
  const trainerCard = (x) => h('a', { class: 'mini', href: '#/trainer/' + x.id }, avatarEl(x.name, x.id, x.avatar_v), h('div', { class: 'b clip' }, x.name),
    h('div', { class: 'muted small clip' }, x.sports.slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), h('div', { class: 'row between' }, h('span', { class: 'price small' }, money(x.price_cents, x.currency)), ratingEl(x, 'tiny')));
  const venueCard = (v) => h('a', { class: 'mini', href: '#/venue/' + v.id }, coverEl(v, 'top'), h('div', { class: 'b clip' }, v.name),
    h('div', { class: 'muted small clip' }, (v.sports || []).slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), ratingEl(v, 'tiny'), h('div', { class: 'small' }, v.distance_km != null ? `${t('from_you')} ${v.distance_km < 10 ? v.distance_km.toFixed(1) : Math.round(v.distance_km)} ${t('km')}` : ''));

  // --- совет дня
  const tip = h('div', { class: 'card tipcard' }, h('span', { class: 'ibox' }, icon('bolt')), h('div', null, h('div', { class: 'small muted' }, t('h_tip')), h('div', { class: 'tiptext' }, tipOfDay())));

  return [
    banner({ title: t('h_banner'), text: goal, href: '#/goal', action: t('h_progress_open'), faces: others.slice(0, 3), more: Math.max(others.length - 3, 0) }),
    dayStrip(sched),
    waitCard(waiting, (r) => [r.trainer_name, r.venue_name].filter(Boolean).join(' · ')),
    planGrid(sched, {
      role: t('h_trainer'), person: (x) => faceOf(x.trainer_id, x.trainer_name), place: (x) => x.venue_name,
      empty: { title: t('h_none_title'), text: t('h_none_text'), href: '#/search/trainers', button: t('h_find_trainer') },
      spare: { title: t('h_q_venues'), text: t('h_spare_venues'), href: '#/search/venues', button: t('h_open') },
      links: [['#/search/map', 'map', t('h_q_map')], ['#/search/venues', 'building', t('h_q_venues')], ['#/requests', 'doc', t('h_q_requests'), waiting.length]],
    }),
    section(t('st_title'), '#/goal', null, metrics(sched, paid, t('st_spent'))),
    section(t('h_around'), '#/search/map', null, miniMap(loc, venues, foot)),
    near(t('h_near_trainers'), others, trainerCard, '#/search/trainers'), near(t('h_near_free'), venues, venueCard, '#/search/venues'), tip,
  ];
}
