import { auth, get, post, put, patch, del } from '../api.js';
import { t, setLocale, locale, LOCALES } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, seg, money, hhmm, toMin, statusBadge } from '../ui.js';
import { state, loadMe, hasRole, getLoc, setLoc, SPORTS } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
const sportLabel = (s) => t('sport_' + s);

// ---------- профиль ----------
export async function profile() {
  const me = state.me;
  const name = h('input', { value: me.name, autocomplete: 'name' });
  const email = h('input', { type: 'email', value: me.email || '', placeholder: 'you@example.com', autocomplete: 'email' });
  let loc = me.locale; const channels = new Set(me.notif_channels);
  const locEl = h('div'), chEl = h('div');
  const drawLoc = () => locEl.replaceChildren(chips(LOCALES.map((l) => [l, { ru: 'Русский', en: 'English', de: 'Deutsch' }[l]]), loc, (l) => { loc = l; drawLoc(); }));
  const drawCh = () => chEl.replaceChildren(h('div', { class: 'chips' }, ['push', 'email'].map((c) => h('button', { class: 'chip' + (channels.has(c) ? ' on' : ''), onClick: () => { channels.has(c) ? channels.delete(c) : channels.add(c); drawCh(); } }, t('ch_' + c)))));
  drawLoc(); drawCh();
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (channels.has('email') && !email.value.trim()) throw new Error(t('email_needed'));
    await patch('/me', { name: name.value.trim(), locale: loc, email: email.value.trim() || null, notif_channels: [...channels] });
    await loadMe(); toast(t('saved')); rerender();
  }) }, t('save'));
  const pushBtn = h('button', { class: 'btn ghost', onClick: () => run(pushBtn, enablePush) }, t('enable_push'));

  const link = (href, icon, title, sub) => h('a', { class: 'card', href }, h('div', { class: 'row' }, h('span', { style: 'font-size:24px' }, icon), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub && h('div', { class: 'muted small' }, sub)), h('span', null, '›')));
  return h('div', null, h('h1', null, t('profile_title')),
    h('div', { class: 'hero' }, h('div', { class: 'row' }, h('div', { class: 'avatar', style: 'background:var(--lime);color:var(--forest)' }, (me.name || '?')[0].toUpperCase()), h('div', null, h('div', { class: 'title', style: 'color:#fff' }, me.name), h('div', { class: 'muted small' }, me.phone)))),
    link('#/trainer-profile', '🏋️', t('trainer_cabinet'), hasRole('trainer') ? t('trainer_on') : t('trainer_off')),
    link('#/my-venues', '🏟', t('venue_cabinet'), hasRole('venue') ? t('venue_on') : t('venue_off')),
    link('#/add-street-venue', '🌳', t('add_street')),
    me.is_admin && link('#/admin', '🛡', t('admin_title'), t('admin_sub')),
    h('h2', null, t('settings')),
    h('div', { class: 'card' }, field(t('name'), name), field('E-mail', email), h('label', { class: 'f' }, t('language')), locEl, h('label', { class: 'f' }, t('notif_channels')), chEl, 'serviceWorker' in navigator && pushBtn, h('div', { class: 'btns' }, save)),
    h('div', { class: 'btns' }, h('button', { class: 'btn danger', onClick: () => { auth.set(null); state.me = null; location.hash = '#/login'; } }, t('logout'))));
}

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function enablePush() {
  if (!('PushManager' in window)) throw new Error(t('push_unsupported'));
  const { public_key } = await get('/push/public-key');
  if (!public_key) throw new Error(t('push_not_configured'));
  if ((await Notification.requestPermission()) !== 'granted') throw new Error(t('push_denied'));
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(public_key) }));
  const j = sub.toJSON();
  await post('/me/push-subscription', { endpoint: j.endpoint, keys: j.keys });
  toast(t('push_on'));
}

// ---------- редактор расписания ----------
export function availabilityEditor(ownerType, ownerId, initial, note) {
  const days = {}; // weekday -> [{s,e}]
  initial.forEach((x) => (days[x.weekday] ||= []).push({ s: hhmm(x.start_min), e: hhmm(x.end_min) }));
  const box = h('div');
  const draw = () => box.replaceChildren(...[0, 1, 2, 3, 4, 5, 6].map((d) => h('div', { class: 'wd' },
    h('div', { class: 'row between' }, h('b', null, t('wd_' + d)), h('button', { class: 'chip', onClick: () => { (days[d] ||= []).push({ s: '18:00', e: '20:00' }); draw(); } }, '+')),
    (days[d] || []).map((sl, i) => h('div', { class: 'slot' },
      h('input', { type: 'time', value: sl.s, onChange: (e) => (sl.s = e.target.value) }), '–', h('input', { type: 'time', value: sl.e, onChange: (e) => (sl.e = e.target.value) }),
      h('button', { class: 'chip', 'aria-label': 'remove', onClick: () => { days[d].splice(i, 1); draw(); } }, '✕'))))));
  draw();
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    const body = Object.entries(days).flatMap(([d, list]) => list.map((x) => ({ weekday: +d, start_min: toMin(x.s), end_min: toMin(x.e) })));
    await put('/availability', body, { owner_type: ownerType, owner_id: ownerId });
    toast(t('saved'));
  }) }, t('save_slots'));
  return h('div', null, h('h2', null, t('availability')), note && h('p', { class: 'muted small' }, note), box, h('div', { class: 'btns' }, btn));
}

// ---------- тренер ----------
export async function trainerProfile() {
  let tp = null;
  try { tp = await get('/trainer-profile'); } catch (e) { if (e.status !== 404) throw e; }
  const slots = tp ? await get('/availability', { owner_type: 'trainer', owner_id: state.me.id }) : [];
  const loc = getLoc();
  const bio = h('textarea', { maxlength: 1000, placeholder: t('bio_ph') }, tp?.bio || '');
  const exp = h('input', { type: 'number', min: 0, max: 70, value: tp?.experience_years ?? 0 });
  const price = h('input', { type: 'number', min: 0, step: 1, value: tp ? tp.price_cents / 100 : 40 });
  const radius = h('input', { type: 'number', min: 1, max: 100, value: tp?.radius_km ?? 5 });
  const sports = new Set(tp?.sports || []);
  const spEl = h('div', { class: 'chips' });
  const drawSp = () => spEl.replaceChildren(...SPORTS.map((s) => h('button', { class: 'chip' + (sports.has(s) ? ' on' : ''), onClick: () => { sports.has(s) ? sports.delete(s) : sports.add(s); drawSp(); } }, sportLabel(s))));
  drawSp();
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (!sports.size) throw new Error(t('pick_sport'));
    await put('/trainer-profile', { bio: bio.value, experience_years: +exp.value, price_cents: Math.round(+price.value * 100), currency: 'EUR', radius_km: +radius.value, sports: [...sports], base_lat: loc.lat, base_lon: loc.lon });
    await loadMe(); toast(t('saved_moderation')); rerender();
  }) }, t('save'));
  return h('div', null, topbar(t('trainer_cabinet'), '#/profile'),
    tp && h('div', { class: 'card row between' }, h('span', null, t('status')), h('span', null, tp.verified_personally && h('span', { class: 'badge lime', style: 'margin-right:6px' }, '✓ ' + t('verified')), statusBadge(tp.moderation_status))),
    !tp && h('p', { class: 'muted' }, t('trainer_intro')),
    h('div', { class: 'card' }, h('label', { class: 'f' }, t('sports')), spEl, field(t('bio'), bio), field(t('experience'), exp), field(t('price_hour'), price), field(t('radius_km'), radius), h('p', { class: 'muted small' }, t('base_point') + `: ${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}`), h('div', { class: 'btns' }, save)),
    tp && availabilityEditor('trainer', state.me.id, slots, t('slots_note')),
    tp && !tp.verified_personally && h('div', { class: 'card', style: 'margin-top:14px' }, h('b', null, t('verify_title')), h('p', { class: 'muted', style: 'margin:6px 0 0' }, t('verify_text'))));
}

// ---------- площадки ----------
export async function myVenues() {
  const rows = await get('/me/venues');
  return h('div', null, topbar(t('venue_cabinet'), '#/profile'),
    rows.length ? rows.map((v) => h('a', { class: 'card', href: '#/venue-form/' + v.id },
      h('div', { class: 'row between' }, h('div', { class: 'title' }, v.name), statusBadge(v.moderation_status)), h('div', { class: 'muted small' }, [t('vt_' + v.type), v.address].filter(Boolean).join(' · ')))) : empty(t('no_my_venues'), t('no_my_venues_hint')),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/venue-form') }, '+ ' + t('add_venue'))),
    h('h2', null, t('venue_requests')), h('a', { class: 'btn ghost', href: '#/requests', style: 'display:block;text-align:center;text-decoration:none' }, t('open_requests')));
}

async function venueFormImpl(id, streetOnly) {
  const v = id ? (await get('/me/venues')).find((x) => x.id === +id) : null;
  if (id && !v) throw new Error(t('not_found'));
  const slots = v && v.type !== 'free_outdoor' ? await get('/availability', { owner_type: 'venue', owner_id: v.id }) : [];
  const loc = getLoc();
  let type = v?.type || (streetOnly ? 'free_outdoor' : 'paid');
  const name = h('input', { value: v?.name || '', placeholder: t('venue_name_ph') });
  const address = h('input', { value: v?.address || '', placeholder: t('address_ph') });
  const lat = h('input', { type: 'number', step: 'any', value: v?.lat ?? loc.lat });
  const lon = h('input', { type: 'number', step: 'any', value: v?.lon ?? loc.lon });
  const price = h('input', { type: 'number', min: 0, step: 1, value: v ? v.price_cents / 100 : 15 });
  const hours = h('input', { value: v?.hours || '', placeholder: '07:00–23:00' });
  const sports = new Set(v?.sports || []);
  const spEl = h('div', { class: 'chips' });
  const drawSp = () => spEl.replaceChildren(...SPORTS.map((s) => h('button', { class: 'chip' + (sports.has(s) ? ' on' : ''), onClick: () => { sports.has(s) ? sports.delete(s) : sports.add(s); drawSp(); } }, sportLabel(s))));
  drawSp();
  const typeEl = h('div'), priceBox = h('div');
  const drawType = () => {
    if (!streetOnly && !v) typeEl.replaceChildren(chips([['paid', t('vt_paid')], ['fitness_center', t('vt_fitness_center')], ['free_outdoor', t('vt_free_outdoor')]], type, (k) => { type = k; drawType(); }));
    priceBox.replaceChildren(type === 'free_outdoor' ? h('p', { class: 'muted small' }, t('street_hint')) : [field(t('price_hour'), price), field(t('hours'), hours)]);
  };
  drawType();
  const geo = h('button', { class: 'btn ghost sm', onClick: () => run(geo, () => new Promise((res) => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => { lat.value = p.coords.latitude.toFixed(5); lon.value = p.coords.longitude.toFixed(5); res(); }, () => { toast(t('loc_denied'), true); res(); }) : res())) }, '📍 ' + t('use_my_location'));
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (!sports.size) throw new Error(t('pick_sport'));
    const body = { name: name.value.trim(), type, address: address.value.trim(), lat: +lat.value, lon: +lon.value, price_cents: type === 'free_outdoor' ? 0 : Math.round(+price.value * 100), currency: 'EUR', hours: type === 'free_outdoor' ? '' : hours.value, tz: v?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin', sports: [...sports] };
    if (v) await patch('/venues/' + v.id, body); else await post('/venues', body);
    await loadMe(); toast(t('saved_moderation'));
    location.hash = streetOnly ? '#/search/venues' : '#/my-venues';
  }) }, v ? t('save') : t('submit_review'));
  return h('div', null, topbar(streetOnly ? t('add_street') : v ? v.name : t('add_venue'), streetOnly ? '#/search/venues' : '#/my-venues'),
    streetOnly && h('p', { class: 'muted' }, t('street_intro')),
    v && h('div', { class: 'card row between' }, h('span', null, t('status')), statusBadge(v.moderation_status)),
    v?.moderation_status === 'rejected' && v.reject_reason && h('div', { class: 'card', style: 'background:#FBDADB' }, t('reason') + ': ' + v.reject_reason),
    h('div', { class: 'card' }, typeEl, field(t('name'), name), field(t('address'), address), h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Lat', lat)), h('div', { class: 'grow' }, field('Lon', lon))), geo, h('div', { style: 'height:12px' }), priceBox, h('label', { class: 'f' }, t('sports')), spEl, h('div', { class: 'btns' }, save)),
    v && v.type !== 'free_outdoor' && availabilityEditor('venue', v.id, slots, t('venue_slots_note').replace('{tz}', v.tz)));
}
export const venueForm = (id) => venueFormImpl(id, false);
export const streetVenue = () => venueFormImpl(null, true);
