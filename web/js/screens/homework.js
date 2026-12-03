// Главная для тех, кто принимает у себя: тренер и владелец площадки.
import { get } from '../api.js';
import { t, locale } from '../i18n.js';
import { h, ratingEl, statusBadge, fmtTime, fmtDate, parseDt, cash } from '../ui.js';
import { state } from '../state.js';
import { needsMe } from './requests.js';
import { banner, dayStrip, planGrid, waitCard, section, inThisWeek, sameDay } from './homeparts.js';

// Каждая дата заявки как отдельное занятие, вместе с данными заявки.
const sessionsOf = (requests) => requests.flatMap((r) => r.instances.map((i) => ({ ...r, ...i, request_id: r.id })));

function stats(sessions, countLabel, priceKey, third) {
  const week = sessions.filter((s) => s.status !== 'cancelled' && inThisWeek(s));
  const sum = week.reduce((a, s) => a + s[priceKey], 0);
  const cell = (value, label) => h('div', { class: 'stat' }, h('b', null, value), h('span', null, label));
  return h('div', { class: 'stats' }, cell(String(week.length), t(countLabel)), cell(cash(sum, week[0]?.currency || 'EUR'), t('hw_income')), cell(...third(week)));
}

// Баннер с деньгами: сколько можно вывести, рядом лица тех, кто записан на этой неделе.
function moneyBanner(wallet, sessions) {
  const people = [...new Map(sessions.filter((s) => s.status !== 'cancelled' && inThisWeek(s)).map((s) => [s.athlete_id, { id: s.athlete_id, name: s.athlete_name }])).values()];
  const sum = wallet?.earnings ? cash(Math.max(wallet.earnings.available_cents, 0)) : cash(0);
  return banner({ title: sum, text: `${t('wal_available')}. ${t('po_btn')} →`, href: '#/wallet', faces: people.slice(0, 3), more: Math.max(people.length - 3, 0) });
}

const reviewCard = (r, about) => h('div', { class: 'card' },
  h('div', { class: 'row between' }, h('b', { class: 'gold' }, '★'.repeat(r.stars), h('span', { class: 'nostar' }, '★'.repeat(5 - r.stars))), h('span', { class: 'muted small' }, new Date(r.created_at + 'Z').toLocaleDateString(locale()))),
  about && h('div', { class: 'muted small', style: 'margin-top:4px' }, about),
  r.text && h('p', { style: 'margin:6px 0 0' }, r.text));

export async function trainerHome(requests) {
  const id = state.me.id;
  const [profile, reviews, money] = await Promise.all([get('/trainer-profile').catch(() => null), get(`/trainers/${id}/reviews`).catch(() => []), get('/wallet').catch(() => null)]);
  const shown = profile?.moderation_status === 'published' ? await get('/trainers/' + id).catch(() => null) : null;
  const sessions = sessionsOf(requests);
  const waiting = requests.filter((r) => needsMe(r, 'trainer'));
  return [
    profile && profile.moderation_status !== 'published' && h('a', { class: 'card row between', href: '#/trainer-profile' }, h('b', null, t('trainer_cabinet')), statusBadge(profile.moderation_status)),
    moneyBanner(money, sessions),
    dayStrip(sessions),
    waitCard(waiting, (r) => [r.athlete_name, r.venue_name].filter(Boolean).join(' · ')),
    planGrid(sessions, {
      role: t('h_athlete'), person: (x) => ({ id: x.athlete_id, name: x.athlete_name }), place: (x) => x.venue_name,
      empty: { title: t('h_none_title'), text: t('hw_none_trainer'), href: '#/trainer-profile', button: t('hw_free_time') },
      spare: { title: t('nav_chats'), text: t('h_spare_chats'), href: '#/chats', button: t('h_open') },
      links: [['#/requests', 'doc', t('h_q_requests'), waiting.length], ['#/trainer-profile', 'clock', t('hw_free_time')], ['#/wallet', 'wallet', t('wallet')]],
    }),
    stats(sessions, 'hw_sessions', 'trainer_price_cents', (week) => [String(new Set(week.map((s) => s.athlete_id)).size), t('hw_athletes')]),
    section(t('hw_my_reviews'), shown && '#/trainer/' + id, t('hw_my_card'), h('div', null,
      shown && shown.reviews_count > 0 && h('div', { class: 'ratingline' }, ratingEl(shown)),
      reviews.length ? reviews.slice(0, 2).map((r) => reviewCard(r)) : h('p', { class: 'muted' }, t('no_reviews')))),
  ];
}

export async function venueHome(requests) {
  const [venues, money] = await Promise.all([get('/me/venues').catch(() => []), get('/wallet').catch(() => null)]);
  const rated = venues.filter((v) => v.reviews_count > 0).sort((a, b) => b.reviews_count - a.reviews_count);
  const top = (rated.length ? rated : venues).slice(0, 3);
  const latest = (await Promise.all(rated.slice(0, 3).map(async (v) => (await get(`/venues/${v.id}/reviews`).catch(() => [])).map((r) => ({ ...r, venue: v.name })))))
    .flat().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 2);
  const sessions = sessionsOf(requests);
  const waiting = requests.filter((r) => needsMe(r, 'venue'));
  const today = sessions.filter((s) => s.status === 'confirmed' && sameDay(parseDt(s.starts_at), new Date())).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return [
    moneyBanner(money, sessions),
    dayStrip(sessions),
    waitCard(waiting, (r) => [r.venue_name, r.athlete_name, `${fmtDate(r.start_at)}, ${fmtTime(r.start_at)}`].join(' · ')),
    planGrid(sessions, {
      role: t('h_athlete'), person: (x) => ({ id: x.athlete_id, name: x.athlete_name }), place: (x) => x.venue_name,
      empty: { title: t('hw_no_bookings'), text: t('hw_none_venue'), href: '#/my-venues', button: t('h_open') },
      spare: { title: t('add_venue'), text: t('h_spare_venue_add'), href: '#/venue-form', button: t('h_open') },
      links: [['#/requests', 'doc', t('h_q_requests'), waiting.length], ['#/my-venues', 'building', t('hw_my_venues')], ['#/wallet', 'wallet', t('wallet')]],
    }),
    today.length > 0 && section(t('hw_today'), null, null, h('div', { class: 'card' }, h('ul', { class: 'tl' }, today.map((s) => h('li', null, h('b', null, fmtTime(s.starts_at)), h('span', { class: 'grow' }, `${s.venue_name} · ${s.athlete_name}`)))))),
    stats(sessions, 'hw_bookings', 'venue_price_cents', (week) => [String(new Set(week.map((s) => s.venue_id)).size), t('hw_busy_venues')]),
    top.length > 0 && section(t('hw_my_venues'), '#/my-venues', null, h('div', null, top.map((v) => h('a', { class: 'card row between', href: '#/venue/' + v.id }, h('div', null, h('div', { class: 'title' }, v.name), h('div', { class: 'muted small' }, v.address)), ratingEl(v))))),
    latest.length > 0 && section(t('hw_venue_reviews'), null, null, h('div', null, latest.map((r) => reviewCard(r, r.venue)))),
  ];
}
