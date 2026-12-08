// Клиент API: токены в localStorage, один автоматический refresh при 401.
import { t } from './i18n.js';
const BASE = '/api/v1';
const KEY = 'fm_tokens';
let tokens = JSON.parse(localStorage.getItem(KEY) || 'null');

export const auth = {
  async logout() {
    if (tokens) await send('POST', '/auth/logout', { body: { refresh_token: tokens.refresh_token } });
    auth.set(null);
  },
  get loggedIn() { return !!tokens; },
  set(t) { tokens = t; t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); },
};

export class ApiError extends Error {
  constructor(status, detail) {
    super(messageOf(detail, status));
    this.status = status;
    this.code = detail && detail.code;
  }
}

function messageOf(detail, status) {
  if (!detail) return `${t('err_code')} ${status}`;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map((d) => (d.msg || '').replace(/^Value error, /, '')).filter(Boolean).join('; ') || `Ошибка ${status}`;
  return detail.message || `${t('err_code')} ${status}`;
}

async function send(method, path, { body, params, bearer } = {}) {
  const qs = params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')) : '';
  const headers = {};
  const raw = typeof Blob !== 'undefined' && body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = raw ? (body.type || 'application/octet-stream') : 'application/json';
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  let res;
  try {
    res = await fetch(BASE + path + qs, { method, headers, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, t('no_connection'));
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data && data.detail);
  return data;
}

let refreshing = null;
async function refresh() {
  if (!tokens) return false;
  const session = tokens;
  refreshing ||= send('POST', '/auth/refresh', { body: { refresh_token: tokens.refresh_token } })
    .then((t) => { if (tokens !== session) return false; auth.set(t); return true; })
    .catch(() => { auth.set(null); return false; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api(method, path, opts = {}) {
  const bearer = tokens && tokens.access_token;
  try {
    return await send(method, path, { ...opts, bearer });
  } catch (e) {
    if (e.status === 401 && bearer && (await refresh())) return send(method, path, { ...opts, bearer: tokens.access_token });
    if (e.status === 401 && bearer) { auth.set(null); location.hash = '#/login'; }
    throw e;
  }
}
export const get = (p, params) => api('GET', p, { params });
export const post = (p, body) => api('POST', p, { body: body ?? {} });
export const put = (p, body, params) => api('PUT', p, { body, params });
export const patch = (p, body) => api('PATCH', p, { body });
export const del = (p, params) => api('DELETE', p, { params });
export const putBlob = (p, blob) => api('PUT', p, { body: blob });
