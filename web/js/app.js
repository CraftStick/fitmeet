import { auth } from './api.js';
import { t, setLocale, locale } from './i18n.js';
import { h } from './ui.js';
import { state, loadMe, loadUnread, loadConfig } from './state.js';
import * as A from './screens/athlete.js';
import * as R from './screens/requests.js';
import * as P from './screens/profile.js';
import * as M from './screens/admin.js';
import * as C from './screens/chat.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');

// [regex, handler, показывать нижнюю навигацию]
const routes = [
  [/^\/login$/, A.login, false],
  [/^\/onboarding$/, A.onboarding, false],
  [/^\/search(?:\/(trainers|venues|map))?$/, A.search, true],
  [/^\/trainer\/(\d+)$/, A.trainerCard, false],
  [/^\/venue\/(\d+)$/, A.venueCard, false],
  [/^\/book\/(\d+)(?:\/(\d+))?$/, A.booking, false],
  [/^\/review\/(\d+)$/, A.review, false],
  [/^\/requests$/, R.list, true],
  [/^\/request\/(\d+)$/, R.detail, false],
  [/^\/chats$/, C.list, true],
  [/^\/chat\/(\d+)$/, C.chat, false],
  [/^\/schedule$/, R.schedule, true],
  [/^\/notifications$/, R.notifications, false],
  [/^\/profile$/, P.profile, true],
  [/^\/trainer-profile$/, P.trainerProfile, false],
  [/^\/my-venues$/, P.myVenues, false],
  [/^\/venue-form(?:\/(\d+))?$/, P.venueForm, false],
  [/^\/add-street-venue$/, P.streetVenue, false],
  [/^\/admin(?:\/(\w+))?$/, M.admin, false],
];

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  requests: '<rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  chats: '<path d="M4 5h16v11H8l-4 4z"/>',
  schedule: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
};
const TABS = ['search', 'requests', 'chats', 'schedule', 'profile'];

function renderNav(active) {
  nav.replaceChildren(...TABS.map((k) => {
    const a = h('a', { href: '#/' + k, class: active === k ? 'on' : '' });
    a.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
    a.append(t('nav_' + k));
    const n = k === 'chats' ? state.chatUnread : k === 'requests' ? state.unread : 0;
    if (n) a.append(h('span', { class: 'dotn' }, n > 9 ? '9+' : n));
    return a;
  }));
}

let token = 0;
async function route() {
  const my = ++token;
  const path = location.hash.replace(/^#/, '') || '/search';
  if (!auth.loggedIn && path !== '/login') { location.hash = '#/login'; return; }
  if (auth.loggedIn && !state.me) {
    try { await loadMe(); } catch { auth.set(null); location.hash = '#/login'; return; }
    if (!state.me.name && path !== '/onboarding') { location.hash = '#/onboarding'; return; }
  }
  for (const [re, handler, withNav] of routes) {
    const m = path.match(re);
    if (!m) continue;
    view.className = withNav ? '' : 'nonav';
    view.replaceChildren(h('div', { class: 'splash' }, '…'));
    try {
      if (auth.loggedIn && withNav) await loadUnread();
      const el = await handler(...m.slice(1));
      if (my !== token) return; // пока грузилось, ушли на другой экран
      view.replaceChildren(el);
      window.scrollTo(0, 0);
    } catch (e) {
      if (my !== token) return;
      view.replaceChildren(h('div', { class: 'empty' }, h('b', null, t('error')), e.message), h('button', { class: 'btn ghost', onClick: route }, t('retry')));
    }
    nav.hidden = !(withNav && auth.loggedIn);
    if (withNav) renderNav(path.split('/')[1]);
    return;
  }
  location.hash = '#/search';
}

// Плашка демо-режима: цены и «подтверждённые» площадки на сервере условные.
const demoBar = h('div', { id: 'demo', hidden: true }, t('demo_banner'));
document.getElementById('app').prepend(demoBar);
loadConfig().then(() => { demoBar.hidden = !state.demo; });

window.addEventListener('hashchange', route);
window.addEventListener('fm:relogin', () => { state.me = null; route(); });
window.addEventListener('fm:rerender', route);
document.documentElement.lang = locale();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
route();
