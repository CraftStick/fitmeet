import { get } from './api.js';
import { setLocale } from './i18n.js';

export const state = { me: null, unread: 0 };

export async function loadMe() {
  state.me = await get('/me');
  setLocale(state.me.locale);
  return state.me;
}
export async function loadUnread() {
  try { state.unread = (await get('/notifications', { unread: true })).length; } catch { state.unread = 0; }
  return state.unread;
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
