import { auth, get, post, put, patch, del, putBlob } from '../api.js';
import { t, setLocale, locale, LOCALES } from '../i18n.js';
import { CURRENCIES, getCurrency, setCurrency, curSymbol, toShown, fromShown, h, run, toast, field, empty, topbar, chips, seg, money, hhmm, toMin, statusBadge, multi, single, expPicker, dropdown, icon as uiIcon, goReplace, avatarEl, squareJpeg } from '../ui.js';
import { addressPicker } from '../geo.js';
import { coverEl } from '../cover.js';
import { state, loadMe, hasRole, getLoc, setLoc, SPORTS } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
const sportLabel = (s) => t('sport_' + s);

// ---------- профиль ----------
export async function profile(showSettings = false) {
  const me = state.me;
  const name = h('input', { value: me.name, autocomplete: 'name' });
  const email = h('input', { type: 'email', value: me.email || '', placeholder: 'you@example.com', autocomplete: 'email' });
  const channels = new Set(me.notif_channels);
  const saveNow = async (data) => { try { await patch('/me', data); await loadMe(); toast(t('saved')); } catch (e) { toast(e.message, true); } };
  const gender = dropdown([['female', t('g_female')], ['male', t('g_male')]], me.gender || '', { placeholder: t('choose'), onPick: (v) => saveNow({ gender: v }) });
  const level = dropdown([['beginner', t('lv_beginner')], ['intermediate', t('lv_intermediate')], ['advanced', t('lv_advanced')]], me.level || '', { placeholder: t('choose'), onPick: (v) => saveNow({ level: v }) });
  // Местоположение для поиска: меняется только здесь, сохраняется сразу после выбора адреса.
  const cur0 = getLoc();
  const myLoc = addressPicker({ value: cur0.label || '', point: cur0.label ? cur0 : null, placeholder: t('address_search_ph'), onPick: async (p) => {
    setLoc(p);
    try { await patch('/me', { home_lat: p.lat, home_lon: p.lon, home_label: p.label }); toast(t('saved')); } catch (e) { toast(e.message, true); }
  } });
  // Своё фото: выбор файла -> квадрат 512x512 -> загрузка. Круглая кнопка с камерой на аватарке.
  const photoInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
  photoInput.addEventListener('change', async () => {
    const f = photoInput.files && photoInput.files[0];
    if (!f) return;
    try { await putBlob('/me/avatar', await squareJpeg(f, 512)); await loadMe(); toast(t('photo_saved')); rerender(); }
    catch (e) { toast(e.message, true); }
    photoInput.value = '';
  });
  const removePhoto = () => run(null, async () => { await del('/me/avatar'); await loadMe(); toast(t('photo_removed')); rerender(); }).catch(() => {});
  const avatarBlock = h('div', { class: 'avwrap' }, avatarEl(me.name || '?', me.id, me.avatar_v, 'big', 'background:var(--accent);color:var(--dark)'),
    h('button', { type: 'button', class: 'avcam', 'aria-label': t('change_photo'), onClick: () => photoInput.click() }, uiIcon('camera')), photoInput);
  // Язык и валюта применяются сразу после выбора, без кнопки «Сохранить»
  const currency = dropdown(CURRENCIES.map((c) => [c, t('cur_' + c)]), getCurrency(), { onPick: (c) => { setCurrency(c); toast(t('saved')); rerender(); } });
  const locEl = dropdown(LOCALES.map((l) => [l, { ru: 'Русский', en: 'English', de: 'Deutsch' }[l]]), locale(), { onPick: async (l) => {
    try { await patch('/me', { locale: l }); await loadMe(); toast(t('saved')); rerender(); }
    catch (e) { toast(e.message, true); }
  } });
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (!email.value.trim()) channels.delete('email'); // без адреса письма слать некуда
    await patch('/me', { name: name.value.trim(), email: email.value.trim() || null, notif_channels: [...channels] });
    await loadMe(); toast(t('saved')); rerender();
  }) }, t('save'));
  const saveChannels = () => patch('/me', { notif_channels: [...channels] }).then(loadMe);
  // Подпункты: какие группы сообщений приходят в канал. Хранится то, что ОТКЛЮЧЕНО; в ленте приложения видно всё.
  const mute = { push: [...(me.notif_mute?.push || [])], email: [...(me.notif_mute?.email || [])] };
  const subs = (ch) => {
    const list = h('div', { class: 'subs', hidden: true }, NOTIF_GROUPS.map((g) => {
      const input = h('input', { type: 'checkbox', role: 'switch', checked: !mute[ch].includes(g) });
      input.addEventListener('change', async () => {
        input.disabled = true;
        const prev = [...mute[ch]];
        mute[ch] = input.checked ? prev.filter((x) => x !== g) : [...prev, g];
        try { await patch('/me', { notif_mute: { push: mute.push, email: mute.email } }); toast(t('saved')); }
        catch (e) { mute[ch] = prev; input.checked = !input.checked; toast(e.message || String(e), true); }
        finally { input.disabled = false; }
      });
      return h('label', { class: 'row between switchrow sub' }, h('span', null, t('ng_' + g)), h('span', { class: 'switch' }, input, h('span', { class: 'knob' })));
    }));
    const toggle = h('button', { type: 'button', class: 'subtoggle', 'aria-expanded': 'false', onClick: () => { list.hidden = !list.hidden; toggle.setAttribute('aria-expanded', String(!list.hidden)); } }, t('which_msgs'), h('span', { class: 'caret' }, '▾'));
    return h('div', { hidden: !channels.has(ch) }, toggle, list);
  };
  const pushSubs = subs('push'), mailSubs = subs('email');
  const pushRow = switchRow(t('ch_push'), '', channels.has('push'), async (on) => {
    if (on) { await enablePush(); channels.add('push'); } else { await disablePush(); channels.delete('push'); }
    await saveChannels();
    pushSubs.hidden = !channels.has('push');
  });
  const mailRow = switchRow(t('ch_email'), '', channels.has('email'), async (on) => {
    if (on) {
      if (!email.value.trim()) { email.focus(); throw new Error(t('email_needed')); }
      channels.add('email');
      await patch('/me', { email: email.value.trim(), notif_channels: [...channels] }).then(loadMe).catch((e) => { channels.delete('email'); throw e; });
    } else { channels.delete('email'); await saveChannels(); }
    mailSubs.hidden = !channels.has('email');
  });

  const link = (href, icon, title, sub) => h('a', { class: 'card', href }, h('div', { class: 'row' }, h('span', { class: 'ibox' }, uiIcon(icon)), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub && h('div', { class: 'muted small' }, sub)), h('span', { class: 'chev' }, uiIcon('chevron'))));
  if (!showSettings) return h('div', null, h('h1', null, t('profile_title')),
    h('div', { class: 'hero' }, h('div', { class: 'row' }, avatarBlock, h('div', null, h('div', { class: 'title' }, me.name), h('div', { class: 'muted small' }, me.phone),
      h('div', { class: 'photolinks' }, h('button', { type: 'button', class: 'plink', onClick: () => photoInput.click() }, t('change_photo')), me.avatar_v ? h('button', { type: 'button', class: 'plink dim', onClick: removePhoto }, t('remove_photo')) : null)))),
    link('#/trainer-profile', 'dumbbell', hasRole('trainer') ? t('trainer_cabinet') : t('become_trainer')),
    hasRole('venue') || me.is_admin ? link('#/my-venues', 'building', t('venue_cabinet'), t('venue_on')) : link('#/my-venues', 'building', t('have_venue'), t('venue_off')),
    (hasRole('venue') || me.is_admin) && link('#/add-street-venue', 'tree', t('add_street')),
    link('#/wallet', 'wallet', t(hasRole('trainer') || hasRole('venue') ? 'wallet' : 'my_payments'), t(hasRole('trainer') || hasRole('venue') ? 'wal_sub' : 'my_payments_sub')),
    me.is_admin && link('#/admin', 'shield', t('admin_title'), t('admin_sub')),
    link('#/settings', 'sliders', t('settings')));
  const theme = dropdown(['auto', 'light', 'dark'].map((key) => [key, t('theme_' + key)]), document.documentElement.dataset.theme || 'auto', { onPick: (key) => {
    localStorage.setItem('fm_theme', key);
    document.documentElement.dataset.theme = key;
  } });
  return h('div', null, topbar(t('settings'), '#/profile'),
    h('div', { class: 'card' }, h('label', { class: 'f' }, t('theme')), theme),
    h('div', { class: 'card' }, field(t('name'), name), field('E-mail', email), h('div', { class: 'btns', style: 'margin:0' }, save)),
    h('div', { class: 'card' }, h('label', { class: 'f' }, t('language')), locEl, h('label', { class: 'f' }, t('currency_label')), currency, h('label', { class: 'f' }, t('my_location')), myLoc.el, h('p', { class: 'muted small', style: 'margin:8px 0 18px' }, t('my_location_hint')), h('label', { class: 'f' }, t('gender_label')), gender, h('label', { class: 'f' }, t('level_label')), level),
    h('h2', null, t('notif_channels')), h('div', { class: 'card' }, ...('serviceWorker' in navigator ? [pushRow, pushSubs, h('div', { class: 'sep' })] : []), mailRow, mailSubs),
    link('#/offer', 'doc', t('offer_title'), t('offer_sub')),
    h('div', { class: 'btns' }, h('button', { class: 'btn danger', onClick: (event) => run(event.currentTarget, async () => {
      await disablePush();
      await auth.logout();
      state.me = null;
      state.unread = state.chatUnread = 0;
      location.hash = '#/login';
    }) }, t('logout'))));
}

export const settings = () => profile(true);

export function offer() {
  return h('div', null, topbar(t('offer_title'), '#/settings'),
    h('div', { class: 'card' }, h('p', { class: 'muted', style: 'margin:0' }, t('offer_placeholder'))));
}

// Вид спорта: человек печатает, приложение предлагает подходящие из списка
function sportPicker(set) {
  const chosen = h('div', { class: 'chips' });
  const sugg = h('div', { class: 'sugg', hidden: true });
  const input = h('input', { placeholder: t('sport_type_ph'), autocomplete: 'off', style: 'margin-top:0' });
  const drawChosen = () => chosen.replaceChildren(...[...set].map((s) => h('button', { type: 'button', class: 'chip on', onClick: () => { set.delete(s); drawChosen(); drawSugg(); } }, sportLabel(s) + '  ✕')));
  const drawSugg = () => {
    const q = input.value.trim().toLowerCase();
    const rows = q ? SPORTS.filter((s) => !set.has(s) && sportLabel(s).toLowerCase().includes(q)) : [];
    sugg.hidden = !q;
    sugg.replaceChildren(...(rows.length ? rows.map((s) => h('button', { type: 'button', class: 'sg', onClick: () => { if (set.size < 10) set.add(s); input.value = ''; drawChosen(); drawSugg(); input.focus(); } }, sportLabel(s))) : [h('div', { class: 'muted small', style: 'padding:10px 14px' }, t('sport_none'))]));
  };
  input.addEventListener('input', drawSugg);
  drawChosen();
  return h('div', { class: 'sportpick' }, chosen, input, sugg);
}

const NOTIF_GROUPS = ['requests', 'sessions', 'chat', 'account'];

function switchRow(title, sub, checked, onChange) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked });
  input.addEventListener('change', async () => {
    input.disabled = true;
    const want = input.checked;
    try { await onChange(want); toast(want ? t('notif_on') : t('notif_off')); }
    catch (e) { input.checked = !want; toast(e.message || String(e), true); }
    finally { input.disabled = false; }
  });
  return h('label', { class: 'row between switchrow' }, h('div', null, h('div', { class: 'title' }, title), sub && h('div', { class: 'muted small' }, sub)), h('span', { class: 'switch' }, input, h('span', { class: 'knob' })));
}

async function disablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  await del('/me/push-subscription', { endpoint: sub.endpoint });
  await sub.unsubscribe();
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
  const exp = expPicker(tp?.experience_months ?? (tp?.experience_years || 0) * 12);
  const price = h('input', { type: 'number', min: 0, step: 1, value: Math.round(tp ? toShown(tp.price_cents, tp.currency) : toShown(4000)) });
  const radius = h('input', { type: 'number', min: 1, max: 100, value: tp?.radius_km ?? 5 });
  const sports = new Set(tp?.sports || []);
  const spEl = sportPicker(sports);
  const places = new Set(tp?.places || ['indoor', 'outdoor']);
  const levels = new Set(tp?.levels || ['beginner', 'intermediate', 'advanced']);
  const gender = dropdown([['any', t('cg_any')], ['female', t('cg_female')], ['male', t('cg_male')]], tp?.client_gender || 'any');
  const base = addressPicker({ value: loc.label || '', point: loc.label ? loc : null, placeholder: t('address_search_ph') });
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (!sports.size) throw new Error(t('pick_sport'));
    const bp = await base.get(); setLoc(bp);
    await put('/trainer-profile', { bio: bio.value, experience_months: exp.get(), price_cents: fromShown(+price.value), currency: 'EUR', radius_km: +radius.value, sports: [...sports], base_lat: bp.lat, base_lon: bp.lon, places: [...places], client_gender: gender.get(), levels: [...levels], tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    await loadMe(); toast(t('saved_moderation')); rerender();
  }) }, t('save'));
  return h('div', null, topbar(t('trainer_cabinet'), '#/profile'),
    tp && h('div', { class: 'card row between' }, h('span', null, t('status')), h('span', null, tp.verified_personally && h('span', { class: 'badge lime', style: 'margin-right:6px' }, '✓ ' + t('verified')), statusBadge(tp.moderation_status))),
    !tp && h('p', { class: 'muted' }, t('trainer_intro')),
    h('div', { class: 'card' }, h('label', { class: 'f' }, t('sports')), spEl, field(t('bio'), bio), h('label', { class: 'f' }, t('experience')), exp, h('div', { style: 'height:14px' }), field(`${t('price_hour')}, ${curSymbol()}`, price), field(t('radius_km'), radius), h('label', { class: 'f' }, t('where_train')), base.el, h('div', { style: 'height:14px' }),
      h('label', { class: 'f' }, t('where_you_train')), dropdown([['indoor', t('indoor')], ['outdoor', t('outdoor')]], places, { multi: true, min: 1, anyLabel: t('no_matter') }),
      h('label', { class: 'f' }, t('whom_label')), gender,
      h('label', { class: 'f' }, t('levels_label')), dropdown([['beginner', t('lv_beginner')], ['intermediate', t('lv_intermediate')], ['advanced', t('lv_advanced')]], levels, { multi: true, min: 1, anyLabel: t('no_matter') }), h('div', { style: 'height:14px' }), h('div', { class: 'btns' }, save)),
    tp && availabilityEditor('trainer', state.me.id, slots, t('slots_note')),
    tp && !tp.verified_personally && h('div', { class: 'card', style: 'margin-top:14px' }, h('b', null, t('verify_title')), h('p', { class: 'muted', style: 'margin:6px 0 0' }, t('verify_text'))));
}

// ---------- площадки ----------
export async function myVenues() {
  const PAGE = 24;
  const lookup = h('input', { type: 'search', placeholder: t('venue_lookup'), autocomplete: 'off' });
  const list = h('div');
  const more = h('button', { class: 'btn ghost', hidden: true }, t('show_more'));
  let rows = [], done = false, busy = false, seq = 0, timer = null;
  const render = () => {
    const searching = lookup.value.trim().length > 0;
    list.replaceChildren(...(rows.length ? rows.map((v) => h('a', { class: 'card', href: '#/venue-form/' + v.id },
      h('div', { class: 'row between' }, h('div', { class: 'title' }, v.name), statusBadge(v.moderation_status)),
      h('div', { class: 'muted small' }, [t('vt_' + v.type), v.address].filter(Boolean).join(' · ')))) : [empty(searching ? t('no_venues') : t('no_my_venues'), searching ? t('no_results_hint') : t('no_my_venues_hint'))]));
    more.hidden = done;
  };
  const load = async (reset) => {
    if (busy && !reset) return;
    const mine = ++seq;
    if (reset) { rows = []; done = false; }
    busy = true; more.disabled = true;
    try {
      const batch = await get('/me/venues', { q: lookup.value.trim() || undefined, limit: PAGE, offset: rows.length });
      if (mine !== seq) return;  // пока грузили, изменился запрос — ответ уже неактуален
      rows.push(...batch);
      if (batch.length < PAGE) done = true;
      render();
    } finally {
      if (mine === seq) { busy = false; more.disabled = false; }
    }
  };
  more.onclick = () => { if (!busy) load(false).catch((e) => toast(e.message, true)); };
  lookup.oninput = () => { clearTimeout(timer); timer = setTimeout(() => load(true).catch((e) => toast(e.message, true)), 250); };
  await load(true);
  return h('div', null, topbar(t('venue_cabinet'), '#/profile'),
    h('div', { class: 'btns', style: 'margin:0 0 14px' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/venue-form') }, '+ ' + t('add_venue')),
      h('a', { class: 'btn ghost', href: '#/requests', style: 'display:block;text-align:center;text-decoration:none' }, t('open_requests'))),
    h('div', { class: 'card' }, field(t('nav_search'), lookup)),
    list, more);
}

async function venueFormImpl(id, streetOnly) {
  let v = null;
  if (id) {
    try { v = await get('/me/venues/' + id); }
    catch (e) {
      if (e.status === 404) { toast(t('not_found'), true); goReplace('#/my-venues'); return h('div'); }
      throw e;
    }
  }
  const slots = v && v.type !== 'free_outdoor' ? await get('/availability', { owner_type: 'venue', owner_id: v.id }) : [];
  const loc = getLoc();
  let indoor = v?.indoor ?? false;
  let type = v?.type || (streetOnly ? 'free_outdoor' : 'paid');
  const name = h('input', { value: v?.name || '', placeholder: t('venue_name_ph') });
  const place = addressPicker({ value: v?.address || '', point: v ? { label: v.address, lat: v.lat, lon: v.lon } : null, placeholder: t('address_ph') });
  const price = h('input', { type: 'number', min: 0, step: 1, value: Math.round(v ? toShown(v.price_cents, v.currency) : toShown(1500)) });
  const hours = h('input', { value: v?.hours || '', placeholder: '07:00–23:00' });
  const sports = new Set(v?.sports || []);
  const spEl = sportPicker(sports);
  const typeEl = h('div'), priceBox = h('div');
  const drawType = () => {
    if (!streetOnly && !v) typeEl.replaceChildren(chips([['paid', t('vt_paid')], ['fitness_center', t('vt_fitness_center')], ['free_outdoor', t('vt_free_outdoor')]], type, (k) => { type = k; drawType(); }));
    priceBox.replaceChildren(...(type === 'free_outdoor' ? [h('p', { class: 'muted small' }, t('street_hint'))] : [
      type === 'paid' && h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: indoor, onChange: (e) => (indoor = e.target.checked) }), t('is_indoor')),
      field(`${t('price_hour')}, ${curSymbol()}`, price), field(t('hours'), hours)].filter(Boolean)));
  };
  drawType();
  const photoPath = v && `/me/venues/${v.id}/photo`;
  const photo = v && h('input', { type: 'file', accept: 'image/*', hidden: true, onChange: (e) => {
    const file = e.target.files[0];
    if (file) run(null, async () => { await putBlob(photoPath, await squareJpeg(file, 768)); rerender(); });
  } });
  const save = h('button', { class: 'btn', onClick: () => run(save, async () => {
    if (!sports.size) throw new Error(t('pick_sport'));
    const spot = await place.get();
    const body = { name: name.value.trim(), type, address: spot.label, indoor: type === 'fitness_center' || (type === 'paid' && indoor), lat: spot.lat, lon: spot.lon, price_cents: type === 'free_outdoor' ? 0 : fromShown(+price.value), currency: 'EUR', hours: type === 'free_outdoor' ? '' : hours.value, tz: v?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin', sports: [...sports] };
    if (v) await patch('/venues/' + v.id, body); else await post('/venues', body);
    await loadMe(); toast(t('saved_moderation'));
    goReplace(streetOnly ? '#/search/venues' : '#/my-venues');
  }) }, v ? t('save') : t('submit_review'));
  return h('div', null, topbar(streetOnly ? t('add_street') : v ? v.name : t('add_venue'), streetOnly ? '#/search/venues' : '#/my-venues'),
    streetOnly && h('p', { class: 'muted' }, t('street_intro')),
    v && h('div', { class: 'card row between' }, h('span', null, t('status')), statusBadge(v.moderation_status)),
    v && h('div', { class: 'card' }, coverEl(v, 'banner'), photo,
      h('div', { class: 'btns' }, h('button', { class: 'btn ghost', onClick: () => photo.click() }, t('change_photo')),
        v.photo_v && h('button', { class: 'btn ghost', onClick: () => run(null, async () => { await del(photoPath); rerender(); }) }, t('remove_photo')))),
    v?.moderation_status === 'rejected' && v.reject_reason && h('div', { class: 'card', style: 'background:#FBDADB' }, t('reason') + ': ' + v.reject_reason),
    h('div', { class: 'card' }, typeEl, field(t('name'), name), h('label', { class: 'f' }, t('address')), place.el, h('div', { style: 'height:14px' }), priceBox, h('label', { class: 'f' }, t('sports')), spEl, h('div', { class: 'btns' }, save)),
    v && v.type !== 'free_outdoor' && availabilityEditor('venue', v.id, slots, t('venue_slots_note').replace('{tz}', v.tz)));
}
export const venueForm = (id) => venueFormImpl(id, false);
export const streetVenue = () => venueFormImpl(null, true);
