// Главная. У каждой роли своя: спортсмен ищет и занимается, тренер и владелец площадки принимают заявки.
import { coverEl } from '../cover.js';
import { get } from '../api.js';
import { t } from '../i18n.js';
import { h, icon, money, avatarEl, ratingEl, seg } from '../ui.js';
import { state, hasRole, getLoc } from '../state.js';
import { needsMe } from './requests.js';
import { header, dayStrip, planGrid, waitCard, section } from './homeparts.js';
import { WEEK_GOAL, weekProgress, athleteStats } from './goal.js';
import { metrics } from '../charts.js';
import { trainerHome, venueHome } from './homework.js';

const KEY = 'fm_home_role';
const tipOfDay = () => { const d = new Date(), n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); return t('tip_' + (n % 14)); };

export async function home() {
  const roles = [...(hasRole('trainer') ? ['trainer'] : []), ...(hasRole('venue') ? ['venue'] : []), 'athlete'];
  const saved = localStorage.getItem(KEY);
  const role = roles.includes(saved) ? saved : roles[0]; // тренеру и владельцу сначала показываем рабочую главную
  const lists = Object.fromEntries(await Promise.all(roles.map(async (r) => [r, await get('/requests', { role: r })])));
  const count = (r) => lists[r].filter((x) => needsMe(x, r)).length;
  const switcher = roles.length > 1 && h('div', { class: 'roleseg' }, seg(roles.map((r) => [r, t('as_' + r) + (r !== role && count(r) ? ` · ${count(r)}` : '')]), role, (r) => { localStorage.setItem(KEY, r); window.dispatchEvent(new Event('fm:rerender')); }));
  const body = role === 'trainer' ? await trainerHome(lists.trainer) : role === 'venue' ? await venueHome(lists.venue) : await athleteHome(lists.athlete);
  return h('div', { class: 'home' }, header(), switcher, body);
}

async function athleteHome(requests) {
  const loc = getLoc(), me = state.me;
  const [{ sessions: sched, paid }, trainers, venues] = await Promise.all([
    athleteStats(),
    get('/trainers', { lat: loc.lat, lon: loc.lon, radius_km: 5, for_gender: me.gender || undefined }),
    get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 5, free: true, limit: 6 }),
  ]);
  const others = trainers.filter((x) => x.id !== me.id);
  const waiting = requests.filter((r) => needsMe(r, 'athlete'));
  const { done } = weekProgress(sched);
  const goal = t('h_progress').replace('{d}', done).replace('{g}', WEEK_GOAL);
  const faceOf = (id, name) => ({ id, name, avatar_v: trainers.find((x) => x.id === id)?.avatar_v });

  // --- рядом с вами
  const near = (title, rows, cardFn, more) => (rows.length ? section(title, more, null, h('div', { class: 'hscroll' }, rows.slice(0, 6).map(cardFn))) : null);
  const trainerCard = (x) => h('a', { class: 'mini', href: '#/trainer/' + x.id }, avatarEl(x.name, x.id, x.avatar_v), h('div', { class: 'b clip' }, x.name),
    h('div', { class: 'muted small clip' }, x.sports.slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), h('div', { class: 'row between' }, h('span', { class: 'price small' }, money(x.price_cents, x.currency)), ratingEl(x, 'tiny')));
  const venueCard = (v) => h('a', { class: 'mini', href: '#/venue/' + v.id }, coverEl(v, 'top'), h('div', { class: 'b clip' }, v.name),
    h('div', { class: 'muted small clip' }, (v.sports || []).slice(0, 2).map((s) => t('sport_' + s)).join(' · ')), ratingEl(v, 'tiny'), h('div', { class: 'small' }, v.distance_km != null ? `${t('from_you')} ${v.distance_km < 10 ? v.distance_km.toFixed(1) : Math.round(v.distance_km)} ${t('km')}` : ''));

  // --- совет дня
  const tip = h('div', { class: 'card tipcard' }, h('span', { class: 'ibox' }, icon('bolt')), h('div', null, h('div', { class: 'small muted' }, t('h_tip')), h('div', { class: 'tiptext' }, tipOfDay())));
  const plan = planGrid(sched, {
    role: t('h_trainer'), person: (x) => faceOf(x.trainer_id, x.trainer_name), place: (x) => x.venue_name,
    empty: { title: t('h_none_title'), text: t('h_none_text'), href: '#/search/trainers', button: t('h_find_trainer') },
    spare: { title: t('h_q_venues'), text: t('h_spare_venues'), href: '#/search/venues', button: t('h_open') },
    links: [['#/search/map', 'map', t('h_q_map')], ['#/search/venues', 'building', t('h_q_venues')], ['#/requests', 'doc', t('h_q_requests'), waiting.length]],
  });
  return [
    h('div', { class: 'home-lead' },
      h('a', { class: 'match-cta', href: '#/match' },
        h('div', { class: 'match-copy' }, h('h2', null, t('match_title')), h('p', null, t('match_home_hint')),
          h('span', { class: 'match-start' }, t('match_home_cta'), icon('chevron'))),
        h('img', { class: 'match-art', src: '/icons/court.svg', alt: '', width: 320, height: 280 })),
      h('a', { class: 'card week-goal', href: '#/goal' },
        h('div', { class: 'row between' }, h('h2', null, t('h_banner')), h('span', { class: 'chev' }, icon('chevron'))),
        h('div', { class: 'goal-count', 'aria-hidden': 'true' }, h('b', null, done), h('span', null, ` / ${WEEK_GOAL}`)),
        h('div', { class: 'goal-meter', 'aria-hidden': 'true' }, Array.from({ length: WEEK_GOAL }, (_, i) => h('span', { class: i < done ? 'on' : '' }))),
        h('div', { class: 'goal-description small muted' }, h('span', { 'aria-hidden': 'true' }, t('g_done')), h('span', { class: 'visually-hidden' }, goal)))),
    h('div', { class: 'home-layout' },
      h('div', { class: 'home-agenda' }, dayStrip(sched), waitCard(waiting, (r) => [r.trainer_name, r.venue_name].filter(Boolean).join(' · ')), plan,
        section(t('st_title'), '#/goal', null, metrics(sched, paid, t('st_spent')))),
      h('div', { class: 'home-discover' }, near(t('h_near_trainers'), others, trainerCard, '#/search/trainers'),
        near(t('h_near_free'), venues, venueCard, '#/search/venues'), tip)),
  ];
}
