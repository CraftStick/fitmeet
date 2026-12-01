import { get } from './api.js';
import { setLocale } from './i18n.js';
import { fx } from './ui.js';

export const state = { me: null, unread: 0, chatUnread: 0, demo: false };

export async function loadMe() {
  state.me = await get('/me');
  setLocale(state.me.locale);
  return state.me;
}
export async function loadUnread() {
  const [n, c] = await Promise.all([get('/notifications', { unread: true }).catch(() => []), get('/chats/unread').catch(() => ({ count: 0 }))]);
  state.unread = n.length; state.chatUnread = c.count;
  return state.unread;
}
export async function loadConfig() {
  try { const c = await get('/config'); state.demo = !!c.demo; if (c.rates) Object.assign(fx.rates, c.rates); } catch { state.demo = false; }
}
export const hasRole = (r) => !!state.me && state.me.roles.includes(r);

const DEFAULT_LOC = { lat: 52.52, lon: 13.405, label: 'Berlin' };
export const getLoc = () => JSON.parse(localStorage.getItem('fm_loc') || 'null') || DEFAULT_LOC;
export const setLoc = (l) => localStorage.setItem('fm_loc', JSON.stringify(l));
export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (p) => { const l = { lat: p.coords.latitude, lon: p.coords.longitude, label: '' }; setLoc(l); resolve(l); },
      reject, { timeout: 8000 });
  });
}
export const SPORTS = ['tennis', 'padel', 'running', 'yoga', 'fitness', 'swimming', 'football', 'basketball', 'boxing', 'crossfit'];
