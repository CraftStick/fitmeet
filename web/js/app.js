import { match } from './screens/match.js';
import { auth } from './api.js';
import { t, setLocale, locale } from './i18n.js';
import { h } from './ui.js';
import { state, loadMe, loadUnread, loadConfig } from './state.js';
import * as A from './screens/athlete.js';
import * as R from './screens/requests.js';
import * as W from './screens/wallet.js';
import * as P from './screens/profile.js';
import * as M from './screens/admin.js';
import * as C from './screens/chat.js';
import * as H from './screens/home.js';
import * as G from './screens/goal.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');
document.documentElement.dataset.theme = localStorage.getItem('fm_theme') || 'auto';
const themeColor = document.querySelector('meta[name="theme-color"]');
const syncThemeColor = () => { themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); };
new MutationObserver(syncThemeColor).observe(document.documentElement, { attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
syncThemeColor();

// [regex, handler, показывать нижнюю навигацию]
const routes = [
  [/^\/login$/, A.login, false],
  [/^\/onboarding$/, A.onboarding, false],
  [/^\/home$/, H.home, true],
  [/^\/goal$/, G.goal, false],
  [/^\/search(?:\/(trainers|venues|map))?$/, A.search, true],
  [/^\/trainer\/(\d+)$/, A.trainerCard, false],
  [/^\/venue\/(\d+)$/, A.venueCard, false],
  [/^\/venue-review\/(\d+)$/, A.venueReview, false],
  [/^\/match$/, match, false],
  [/^\/book\/(\d+)\/(\d+)\/(\d+)\/([^/]+)$/, A.booking, false],
  [/^\/book\/(\d+)(?:\/(\d+))?$/, A.booking, false],
  [/^\/review\/(\d+)$/, A.review, false],
  [/^\/requests$/, R.list, true],
  [/^\/request\/(\d+)$/, R.detail, false],
  [/^\/chats$/, C.list, true],
  [/^\/chat\/(\d+)$/, C.chat, false],
  [/^\/schedule(?:\/(\d{4}-\d\d-\d\d))?$/, R.schedule, true],
  [/^\/wallet$/, W.wallet, false],
  [/^\/notifications$/, R.notifications, false],
  [/^\/profile$/, P.profile, true],
  [/^\/settings$/, P.settings, false],
  [/^\/offer$/, P.offer, false],
  [/^\/trainer-profile$/, P.trainerProfile, false],
  [/^\/my-venues$/, P.myVenues, false],
  [/^\/venue-form(?:\/(\d+))?$/, P.venueForm, false],
  [/^\/add-street-venue$/, P.streetVenue, false],
  [/^\/admin(?:\/(\w+))?$/, M.admin, false],
];

const ICONS = {
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chats: '<path d="M4 5h16v11H8l-4 4z"/>',
  schedule: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
};
const TABS = ['home', 'search', 'chats', 'schedule', 'profile'];

// Меню строим один раз и дальше только переключаем активную вкладку и счётчики: плашка переходит плавно.
function renderNav(active) {
  if (nav.children.length !== TABS.length || nav.dataset.lang !== locale()) {
    nav.dataset.lang = locale();
    nav.replaceChildren(...TABS.map((k) => {
      const label = t('nav_' + k);
      const a = h('a', { href: '#/' + k, 'data-tab': k, 'aria-label': label });
      a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
      a.append(h('span', { class: 'nav-label' }, label));
      return a;
    }));
  }
  for (const a of nav.children) {
    const k = a.dataset.tab;
    a.classList.toggle('on', active === k);
    if (active === k) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
    const n = k === 'chats' ? state.chatUnread : k === 'home' ? state.unread : 0;
    let dot = a.querySelector('.dotn');
    if (n && !dot) { dot = h('span', { class: 'dotn', 'aria-hidden': 'true' }); a.append(dot); }
    if (dot) { if (n) dot.textContent = n > 9 ? '9+' : String(n); else dot.remove(); }
  }
}

const stack = [];
let replacing = false;
window.__fmDepth = () => stack.length;
window.addEventListener('fm:replace', () => { replacing = true; });

let unreadPending;
function refreshUnread() {
  unreadPending ??= loadUnread().finally(() => { unreadPending = null; });
  return unreadPending;
}

nav.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-tab]');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.hash === location.hash) return;
  history.pushState(null, '', link.hash);
  route();
});

const tabViews = new Map();
const preparing = new Map();
function prepareTab(path, handler) {
  if (preparing.has(path)) return preparing.get(path);
  const pending = Promise.resolve().then(() => handler()).then(content => {
    const pane = h('div', null, content);
    if (preparing.get(path) === pending) {
      tabViews.set(path, { pane, handler, created: Date.now() });
    }
    return pane;
  }).finally(() => {
    if (preparing.get(path) === pending) preparing.delete(path);
  });
  preparing.set(path, pending);
  return pending;
}

function warmTabs() {
  for (const name of TABS) {
    const path = '/' + name;
    if (tabViews.has(path) || preparing.has(path)) continue;
    const [, handler] = routes.find(([pattern]) => pattern.test(path));
    // При ошибке обычное открытие вкладки повторит запрос.
    prepareTab(path, handler).catch(() => {});
  }
}

const TAB_VIEW_TTL = 60000;
let visibleScreen = null;
function clearTabViews() {
  for (const { pane } of tabViews.values()) {
    if (pane !== visibleScreen) pane.remove();
  }
  tabViews.clear();
  preparing.clear();
}

let token = 0;
async function route() {
  const my = ++token;
  const path = location.hash.replace(/^#/, '') || '/home';
  if (!auth.loggedIn && path !== '/login') { location.hash = '#/login'; return; }
  if (auth.loggedIn && !state.me) {
    try { await loadMe(); } catch { auth.set(null); location.hash = '#/login'; return; }
    if (!state.me.name && path !== '/onboarding') { location.hash = '#/onboarding'; return; }
  }
  for (const [re, handler, withNav] of routes) {
    const m = path.match(re);
    if (!m) continue;
    const tab = path.split('/')[1];
    const cacheable = TABS.includes(tab) && path === '/' + tab;
    if (!withNav || !TABS.includes(tab)) clearTabViews();
    const cached = cacheable ? tabViews.get(path) : null;
    const unread = auth.loggedIn && withNav ? refreshUnread() : null;
    if (!view.childElementCount) view.replaceChildren(h('div', { class: 'splash' }, '…'));
    let screen = cached?.pane, failed = null;
    if (!screen) {
      try {
        screen = cacheable ? await prepareTab(path, handler) : h('div', null, await handler(...m.slice(1)));
      } catch (e) { failed = e; }
    }
    if (my !== token) return;
    view.className = withNav ? '' : 'nonav';
    if (failed) {
      screen = h('div', null, h('div', { class: 'empty' }, h('b', null, t('error')), failed.message),
        h('button', { class: 'btn ghost', onClick: route }, t('retry')));

    }
    if (visibleScreen) visibleScreen.savedScroll = window.scrollY;
    if (!screen.isConnected) view.append(screen);
    screen.hidden = false;
    visibleScreen = screen;
    const retained = new Set([...tabViews.values()].map(({ pane }) => pane));
    for (const child of [...view.children]) {
      if (child === screen) continue;
      if (retained.has(child)) child.hidden = true;
      else child.remove();
    }

    // Обновляем только скрытую вкладку, оставляя открытый экран на месте.
    for (const [key, entry] of tabViews) {
      if (!entry.pane.hidden || entry.refreshing || Date.now() - entry.created < TAB_VIEW_TTL) continue;
      entry.refreshing = true;
      Promise.resolve().then(() => entry.handler()).then((fresh) => {
        if (tabViews.get(key) !== entry || !entry.pane.hidden) return;
        entry.pane.replaceChildren(fresh);
        entry.created = Date.now();
      }).catch(() => {}).finally(() => { entry.refreshing = false; });
    }
    window.scrollTo({ top: screen.savedScroll || 0, behavior: 'instant' });
    if (cacheable && !failed) requestAnimationFrame(() => { if (my === token) warmTabs(); });
    nav.hidden = !(withNav && auth.loggedIn);
    if (withNav) renderNav(tab);
    unread?.then(() => {
      if (my !== token) return;
      renderNav(tab);
      const badge = screen.querySelector('.bell .dotn');
      const bell = screen.querySelector('.bell');
      if (!state.unread) badge?.remove();
      else if (badge) badge.textContent = state.unread > 9 ? '9+' : state.unread;
      else bell?.append(h('span', { class: 'dotn' }, state.unread > 9 ? '9+' : state.unread));
    });
    if (replacing) { stack[Math.max(stack.length - 1, 0)] = path; replacing = false; }
    else if (stack.length > 1 && stack[stack.length - 2] === path) stack.pop();
    else if (stack[stack.length - 1] !== path) stack.push(path);
    return;
  }
  location.hash = '#/home';
}

// Плашка демо-режима: цены и «подтверждённые» площадки на сервере условные.
loadConfig(); // курсы валют и флаг демо-режима с сервера

window.addEventListener('hashchange', route);
window.addEventListener('fm:relogin', () => { clearTabViews(); state.me = null; route(); });
window.addEventListener('fm:rerender', () => { clearTabViews(); route(); });
document.documentElement.lang = locale();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
route();
