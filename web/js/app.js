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
  [/^\/trainer-profile$/, P.trainerProfile, false],
  [/^\/my-venues$/, P.myVenues, false],
  [/^\/venue-form(?:\/(\d+))?$/, P.venueForm, false],
  [/^\/add-street-venue$/, P.streetVenue, false],
  [/^\/admin(?:\/(\w+))?$/, M.admin, false],
];

const ICONS = {
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  requests: '<rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 9h6M9 13h6M9 17h3"/>',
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
      const a = h('a', { href: '#/' + k, 'data-tab': k });
      a.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>`;
      a.append(t('nav_' + k));
      return a;
    }));
  }
  for (const a of nav.children) {
    const k = a.dataset.tab;
    a.classList.toggle('on', active === k);
    const n = k === 'chats' ? state.chatUnread : k === 'home' ? state.unread : 0;
    let dot = a.querySelector('.dotn');
    if (n && !dot) { dot = h('span', { class: 'dotn' }); a.append(dot); }
    if (dot) { if (n) dot.textContent = n > 9 ? '9+' : String(n); else dot.remove(); }
  }
}

// Направление перехода: между вкладками — вправо/влево по порядку, вглубь — справа, назад на вкладку — слева.
const ORDER = TABS;
let prevPath = null;
const stack = []; // экраны приложения по порядку; «назад» работает, если в стеке больше одного
let replacing = false;
window.__fmDepth = () => stack.length;
window.addEventListener('fm:replace', () => { replacing = true; });
function slideFrom(prev, next) {
  if (!prev) return 0;
  const a = ORDER.indexOf(prev.split('/')[1]), b = ORDER.indexOf(next.split('/')[1]);
  if (a >= 0 && b >= 0) return Math.sign(b - a) * 28;
  if (b < 0 && a >= 0) return 28;
  if (a < 0 && b >= 0) return -28;
  return 0;
}


view.addEventListener('animationend', (e) => { if (e.target === view) view.classList.remove('vin'); }); // слой анимации не держим постоянно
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
    const dx = slideFrom(prevPath, path);
    const hadContent = view.childElementCount > 0;
    // Старый экран не заменяем заглушкой, а мягко приглушаем, пока грузится новый.
    // Приглушаем только если данные грузятся дольше ~100 мс: быстрые переходы идут без паузы и мигания.
    let dimTimer = null;
    if (hadContent) { view.style.setProperty('--dx', dx + 'px'); view.classList.remove('vin'); dimTimer = setTimeout(() => view.classList.add('vout'), 100); }
    else view.replaceChildren(h('div', { class: 'splash' }, '…'));
    let el, failed = null;
    try {
      // Счётчик уведомлений и данные экрана грузим одновременно, а не по очереди.
      [, el] = await Promise.all([auth.loggedIn && withNav ? loadUnread() : null, handler(...m.slice(1))]);
    } catch (e) { failed = e; }
    clearTimeout(dimTimer);
    if (my !== token) return; // пока грузилось, ушли на другой экран
    view.className = withNav ? '' : 'nonav';
    if (failed) view.replaceChildren(h('div', { class: 'empty' }, h('b', null, t('error')), failed.message), h('button', { class: 'btn ghost', onClick: route }, t('retry')));
    else view.replaceChildren(el);
    window.scrollTo(0, 0);
    view.style.setProperty('--dx', dx + 'px');
    void view.offsetWidth; // перезапуск анимации появления
    view.classList.add('vin');
    nav.hidden = !(withNav && auth.loggedIn);
    if (withNav) renderNav(path.split('/')[1]);
    if (replacing) { stack[Math.max(stack.length - 1, 0)] = path; replacing = false; }
    else if (stack.length > 1 && stack[stack.length - 2] === path) stack.pop();
    else if (stack[stack.length - 1] !== path) stack.push(path);
    prevPath = path;
    return;
  }
  location.hash = '#/home';
}

// Плашка демо-режима: цены и «подтверждённые» площадки на сервере условные.
loadConfig(); // курсы валют и флаг демо-режима с сервера

window.addEventListener('hashchange', route);
window.addEventListener('fm:relogin', () => { state.me = null; route(); });
window.addEventListener('fm:rerender', route);
document.documentElement.lang = locale();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
route();
