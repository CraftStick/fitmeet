import { auth, get, post, patch } from '../api.js';
import { t, setLocale, locale, LOCALES } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, seg, money, initials, hhmm, fmtDateTime, statusBadge, icon, dropdown, expText } from '../ui.js';
import { addressPicker, reverse } from '../geo.js';
import { state, loadMe, hasRole, getLoc, setLoc, SPORTS } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));

// ---------- вход ----------
export function login() {
  let phone = '+49', step = 1, devCode = '';
  const box = h('div');
  function draw() {
    const err = h('div', { class: 'err' });
    const phoneIn = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', value: phone, placeholder: '+491512345678' });
    const codeIn = h('input', { class: 'otp', inputmode: 'numeric', maxlength: 4, autocomplete: 'one-time-code', value: devCode, placeholder: '••••' });
    const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
      err.textContent = '';
      if (step === 1) {
        phone = phoneIn.value.trim();
        const r = await post('/auth/otp/request', { phone });
        devCode = r.dev_code || '';
        step = 2; draw();
      } else {
        const tok = await post('/auth/otp/verify', { phone, code: codeIn.value.trim() });
        auth.set({ access_token: tok.access_token, refresh_token: tok.refresh_token });
        state.me = null;
        location.hash = '#/search';
        rerender();
      }
    }) }, step === 1 ? t('get_code') : t('sign_in'));
    box.replaceChildren(
      h('div', { class: 'center', style: 'margin:30px 0 26px' }, h('div', { class: 'logo' }, 'Fit', h('i', null, 'Meet')), h('p', { class: 'muted' }, t('tagline'))),
      chips(LOCALES.map((l) => [l, l.toUpperCase()]), locale(), (l) => { setLocale(l); draw(); }),
      h('div', { class: 'card' },
        step === 1 ? [field(t('phone'), phoneIn), h('p', { class: 'small muted' }, t('phone_hint'))]
          : [h('p', null, t('code_sent').replace('{p}', phone)), devCode && h('p', { class: 'badge lime' }, t('dev_code') + ': ' + devCode), field(t('code'), codeIn)],
        err, h('div', { class: 'btns' }, btn, step === 2 && h('button', { class: 'btn ghost', onClick: () => { step = 1; draw(); } }, t('change_phone')))),
    );
    (step === 1 ? phoneIn : codeIn).addEventListener('keydown', (e) => e.key === 'Enter' && btn.click());
  }
  draw();
  return h('div', null, box);
}

export function onboarding() {
  const name = h('input', { autocomplete: 'name', placeholder: t('name_ph'), value: state.me?.name || '' });
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    if (name.value.trim().length < 2) throw new Error(t('name_required'));
    await patch('/me', { name: name.value.trim(), locale: locale() });
    await loadMe();
    location.hash = '#/search';
  }) }, t('continue'));
  return h('div', null,
    h('h1', null, t('welcome')), h('p', { class: 'muted' }, t('welcome_text')),
    chips(LOCALES.map((l) => [l, l.toUpperCase()]), locale(), (l) => { setLocale(l); rerender(); }),
    h('div', { class: 'card' }, field(t('name'), name), btn));
}

// ---------- поиск ----------
let filtersOpen = false;
const synced = new Set(); // районы, которые уже подгрузили из OpenStreetMap в этой сессии
const filters = { sport: '', radius: 10, verified: false, place: '', price: '', tplace: '', tlevel: '' };
const sportLabel = (s) => t('sport_' + s);

export function search(tab = 'trainers') {
  const root = h('div');
  const loc = getLoc();
  const head = h('div');
  const list = h('div');
  const picker = h('div', { hidden: true, class: 'card' });
  const changeBtn = h('button', { class: 'chip', onClick: () => {
    if (!picker.hidden) { picker.hidden = true; return; }
    picker.replaceChildren(h('b', null, t('where_search')), h('div', { style: 'height:8px' }), addressPicker({ value: loc.label || '', point: loc, onPick: (p) => { setLoc(p); rerender(); } }).el);
    picker.hidden = false;
  } }, t('change'));
  if (!loc.label && loc.lat !== 52.52) reverse(loc.lat, loc.lon).then((r) => { if (r.label) { setLoc({ ...loc, label: r.label }); rerender(); } });

  const sportSel = h('select', { class: 'sportsel', onChange: (e) => { filters.sport = e.target.value; draw(); } },
    h('option', { value: '' }, t('all_sports')), SPORTS.map((s) => h('option', { value: s, selected: filters.sport === s }, sportLabel(s))));
  // Панель фильтров: расстояние + остальное; кнопка-иконка стоит в одной строке с видом спорта
  const filterBlock = (groups) => {
    const active = groups.filter(([k]) => filters[k]).length;
    const panel = h('div', { class: 'fpanel', hidden: !filtersOpen },
      groups.map(([k, opts]) => chips(opts, filters[k], (v) => { filters[k] = v; rerender(); })));
    const toggle = h('button', { class: 'iconbtn' + (active ? ' on' : ''), 'aria-label': t('filters'), 'aria-expanded': String(filtersOpen), onClick: () => { filtersOpen = !filtersOpen; panel.hidden = !filtersOpen; toggle.setAttribute('aria-expanded', String(filtersOpen)); } },
      icon('sliders'), active ? h('span', { class: 'dot' }, String(active)) : null);
    return { toggle, panel };
  };
  const kmIn = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 3, value: filters.radius, list: 'kmlist', 'aria-label': t('search_radius') });
  const fit = () => { kmIn.style.width = `calc(${Math.max(1, String(kmIn.value).length)}ch + 3px)`; };
  fit(); kmIn.addEventListener('input', () => { let d = kmIn.value.replace(/\D/g, '').slice(0, 3); if (+d > 100) d = '100'; kmIn.value = d; fit(); });
  const applyKm = () => { const v = Math.round(+kmIn.value); if (v >= 1 && v <= 100) { if (v !== filters.radius) { filters.radius = v; rerender(); } } else kmIn.value = filters.radius; };
  kmIn.addEventListener('change', applyKm);
  kmIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); kmIn.blur(); } });
  const kmBox = h('label', { class: 'kmbox' }, kmIn, h('span', null, t('km')), h('datalist', { id: 'kmlist' }, [3, 5, 10, 25, 50].map((r) => h('option', { value: r }))));
  const placeGroup = ['place', [['', t('any_place')], ['indoor', t('indoor')], ['outdoor', t('outdoor')]]];
  const fb = tab === 'trainers'
    ? filterBlock([['tplace', placeGroup[1]], ['tlevel', [['', t('any_level')], ['beginner', t('lv_beginner')], ['intermediate', t('lv_intermediate')], ['advanced', t('lv_advanced')]]]])
    : filterBlock([placeGroup, ['price', [['', t('any_price')], ['free', t('free_only')], ['paid', t('paid_only')]]]]);

  head.append(
    h('h1', null, t('search_title')),
    h('div', { class: 'row between', style: 'margin-bottom:10px' }, h('span', { class: 'locline' }, icon('pin'), loc.label || t('loc_unnamed')), changeBtn),
    picker,
    seg([['trainers', t('trainers')], ['venues', t('venues')], ['map', t('map')]], tab, (k) => (location.hash = '#/search/' + k)),
    h('div', { class: 'row filterrow' }, h('div', { class: 'grow' }, sportSel), kmBox, fb.toggle),
    fb.panel,
  );
  const osmNote = h('div', { class: 'osmnote', hidden: true });
  let shown = 50;
  root.append(head, osmNote, list);

  async function draw() {
    list.replaceChildren(h('p', { class: 'muted center' }, '…'));
    const base = { lat: loc.lat, lon: loc.lon, radius_km: filters.radius, sport: filters.sport || undefined };
    if (tab === 'trainers') {
      const rows = await get('/trainers', { ...base, place: filters.tplace || undefined, level: filters.tlevel || undefined, for_gender: state.me?.gender || undefined });
      list.replaceChildren(...(rows.length ? rows.map(trainerRow) : [empty(t('no_trainers'), t('no_results_hint'))]));
    } else {
      const rows = await get('/venues', { ...base, limit: tab === 'map' ? 300 : shown, indoor: filters.place ? filters.place === 'indoor' : undefined, free: filters.price ? filters.price === 'free' : undefined });
      if (tab === 'venues') {
        list.replaceChildren(
          ...((hasRole('venue') || state.me?.is_admin) ? [h('button', { class: 'btn dark', style: 'margin-bottom:12px', onClick: () => (location.hash = '#/add-street-venue') }, '+ ' + t('add_street'))] : []),
          ...(rows.length ? rows.map(venueRow) : [empty(t('no_venues'), t('no_results_hint'))]),
          ...(rows.length >= shown ? [h('button', { class: 'btn ghost', onClick: () => { shown += 50; draw(); } }, t('show_more'))] : []));
      } else drawMap(list, rows, loc);
    }
  }

  // Залы и площадки из OpenStreetMap подгружаются в фоне: сервис может отвечать до минуты, экран не блокируем.
  async function sync() {
    if (tab === 'trainers') return;
    const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)},${filters.radius}`;
    if (synced.has(key)) return;
    osmNote.hidden = false;
    osmNote.replaceChildren(h('span', { class: 'spin' }), t('osm_loading'));
    try {
      const r = await post(`/venues/osm/sync?lat=${loc.lat}&lon=${loc.lon}&radius_km=${filters.radius}`);
      synced.add(key);
      osmNote.hidden = true;
      if (r.imported > 0 && root.isConnected) draw();
    } catch {
      osmNote.replaceChildren(h('span', null, t('osm_failed')), h('button', { class: 'chip', onClick: sync }, t('retry')));
    }
  }
  draw().catch((e) => toast(e.message, true));
  sync();
  return root;
}

function drawMap(list, venues, loc) {
  if (!window.L) { list.replaceChildren(empty(t('map_unavailable'))); return; }
  const el = h('div', { class: 'map' });
  list.replaceChildren(el, venues.length ? h('div', { class: 'legend' }, h('span', null, h('i', { class: 'lg on' }), t('legend_ok')), h('span', null, h('i', { class: 'lg' }), t('legend_osm'))) : empty(t('no_venues'), t('no_results_hint')));
  const map = L.map(el, { attributionControl: false }).setView([loc.lat, loc.lon], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
  L.circleMarker([loc.lat, loc.lon], { radius: 8, color: '#163300', fillColor: '#9FE870', fillOpacity: 1 }).addTo(map).bindTooltip(t('you_are_here'));
  if (venues.length) map.fitBounds(L.latLngBounds([[loc.lat, loc.lon], ...venues.map((v) => [v.lat, v.lon])]).pad(0.2), { maxZoom: 15 });
  for (const v of venues) {
    const pop = h('div', null, h('b', null, v.name), h('div', null, priceText(v)), h('a', { href: '#/venue/' + v.id }, t('details') + ' →'));
    L.circleMarker([v.lat, v.lon], { radius: 9, weight: 2, color: '#fff', fillColor: unclaimed(v) ? '#8A9084' : '#163300', fillOpacity: 0.95 }).addTo(map).bindPopup(pop);
  }
  setTimeout(() => map.invalidateSize(), 50);
}

const dist = (d) => (d == null ? '' : `${d < 10 ? d.toFixed(1) : Math.round(d)} ${t('km')}`);

function trainerRow(x) {
  return h('a', { class: 'card', href: '#/trainer/' + x.id },
    h('div', { class: 'row' }, h('div', { class: 'avatar' }, initials(x.name)),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, x.name),
        h('div', { class: 'muted small' }, x.sports.map(sportLabel).join(' · '))),
      h('div', { style: 'text-align:right' }, h('div', { class: 'price' }, money(x.price_cents, x.currency)), h('div', { class: 'muted small' }, dist(x.distance_km)))));
}

// Объект из OpenStreetMap, у которого ещё нет подтверждённого владельца (уличные бесплатные бронируются без владельца).
export const unclaimed = (v) => v.source === 'osm' && !v.has_owner && v.type !== 'free_outdoor';
const bookable = (v) => !unclaimed(v);
export const priceText = (v) => (v.price_known === false ? t('price_unknown') : v.price_cents ? money(v.price_cents, v.currency) : t('free'));

function venueRow(v) {
  return h('a', { class: 'card', href: '#/venue/' + v.id },
    h('div', { class: 'row' }, h('div', { class: 'avatar v' }, v.type === 'free_outdoor' ? '🌳' : '🏟'),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, v.name), h('div', { class: 'muted small' }, [t('vt_' + v.type), v.address].filter(Boolean).join(' · ')), v.verified_personally && h('span', { class: 'badge lime', style: 'margin-top:6px' }, '✓ ' + t('verified')), unclaimed(v) && h('span', { class: 'badge', style: 'margin-top:6px' }, t('unclaimed'))),
      h('div', { style: 'text-align:right' }, h('div', { class: v.price_known === false ? 'muted small' : 'price' }, priceText(v)), h('div', { class: 'muted small' }, dist(v.distance_km)))));
}

// ---------- карточки ----------
export function slotsView(slots, note) {
  if (!slots.length) return h('p', { class: 'muted small' }, t('no_slots'));
  const byDay = {};
  slots.forEach((s) => (byDay[s.weekday] ||= []).push(`${hhmm(s.start_min)}–${hhmm(s.end_min)}`));
  return h('div', null, h('dl', { class: 'kv' }, Object.keys(byDay).sort().map((d) => [h('dt', null, t('wd_' + d)), h('dd', null, byDay[d].join(', '))])), note && h('p', { class: 'muted small' }, note));
}

// Кнопка «Написать»: открывает (или создаёт) диалог с пользователем.
export function writeButton(userId, label = t('write_trainer')) {
  const b = h('button', { class: 'btn ghost', onClick: () => run(b, async () => { const c = await post('/chats', { user_id: +userId }); location.hash = '#/chat/' + c.id; }) }, icon('chat'), label);
  return b;
}

export async function trainerCard(id) {
  const [x, reviews, slots] = await Promise.all([get('/trainers/' + id), get(`/trainers/${id}/reviews`), get('/availability', { owner_type: 'trainer', owner_id: id })]);
  return h('div', null, topbar(x.name, '#/search'),
    h('div', { class: 'hero' }, h('div', { class: 'row' }, h('div', { class: 'avatar', style: 'background:var(--lime);color:var(--forest)' }, initials(x.name)), h('div', null, h('div', { class: 'price', style: 'color:#fff' }, money(x.price_cents, x.currency) + ' / ' + t('hour')), h('div', { class: 'muted small' }, x.sports.map(sportLabel).join(' · '))))),
    x.bio && h('div', { class: 'card' }, h('p', { style: 'margin:0' }, x.bio)),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' }, h('dt', null, t('experience')), h('dd', null, expText(x.experience_months ?? x.experience_years * 12)), h('dt', null, t('radius')), h('dd', null, `${t('up_to')} ${x.radius_km} ${t('km')}`),
      h('dt', null, t('trains_at')), h('dd', null, x.places.map((p) => t(p === 'indoor' ? 'indoor' : 'outdoor')).join(', ')),
      h('dt', null, t('trains_whom')), h('dd', null, [t('cg_' + x.client_gender), x.levels.length < 3 ? x.levels.map((l) => t('lv_' + l)).join(', ') : null].filter(Boolean).join(' · ')))),
    h('h2', null, t('availability')), h('div', { class: 'card' }, slotsView(slots, t('slots_note'))),
    h('h2', null, `${t('reviews')} (${reviews.length})`),
    reviews.length ? reviews.map((r) => h('div', { class: 'card' }, h('div', { class: 'row between' }, h('b', null, '★'.repeat(r.stars)), h('span', { class: 'muted small' }, new Date(r.created_at + 'Z').toLocaleDateString(locale()))), r.text && h('p', { style: 'margin:6px 0 0' }, r.text))) : h('p', { class: 'muted' }, t('no_reviews')),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/book/' + id) }, t('book')), writeButton(id)));
}

export async function venueCard(id) {
  const [v, slots] = await Promise.all([get('/venues/' + id), get('/availability', { owner_type: 'venue', owner_id: id })]);
  const claim = unclaimed(v) ? await get(`/venues/${id}/claim`).catch(() => ({ status: null })) : null;
  return h('div', null, topbar(v.name, '#/search/venues'),
    h('div', { class: 'hero' }, h('div', { class: 'price', style: 'color:#fff' }, v.price_known === false ? t('price_unknown') : v.price_cents ? money(v.price_cents, v.currency) + ' / ' + t('hour') : t('free')), h('div', { class: 'muted' }, t('vt_' + v.type) + ' · ' + (v.indoor ? t('indoor') : t('outdoor'))),
      v.verified_personally && h('div', { style: 'margin-top:12px' }, h('span', { class: 'badge lime' }, '✓ ' + t('verified')))),
    claim && claimBox(v, claim),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' }, v.address && [h('dt', null, t('address')), h('dd', null, v.address)], v.hours && [h('dt', null, t('hours')), h('dd', null, v.hours)], h('dt', null, t('sports')), h('dd', null, v.sports.map(sportLabel).join(', ')))),
    v.type !== 'free_outdoor' && !unclaimed(v) && [h('h2', null, t('availability')), h('div', { class: 'card' }, slotsView(slots))],
    h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/search/trainers') }, t('find_trainer_here'))),
    v.source === 'osm' && h('p', { class: 'muted small center', style: 'margin-top:14px' }, t('osm_credit') + ' ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap')));
}

// Площадка из OpenStreetMap без владельца: бронировать нельзя, владелец может заявить права.
function claimBox(v, claim) {
  const form = h('div', { hidden: true });
  const note = h('textarea', { maxlength: 300, placeholder: t('claim_note_ph') });
  const send = h('button', { class: 'btn', onClick: () => run(send, async () => {
    await post(`/venues/${v.id}/claim`, { note: note.value });
    toast(t('claim_sent')); rerender();
  }) }, t('claim_send'));
  form.append(field(t('claim_note'), note), h('div', { class: 'btns' }, send));
  const open = h('button', { class: 'btn dark', onClick: () => { form.hidden = !form.hidden; } }, t('claim_btn'));
  return h('div', { class: 'card', style: 'background:#fff' },
    h('b', null, t('unclaimed_title')), h('p', { class: 'muted', style: 'margin:6px 0 12px' }, t('unclaimed_text')),
    claim.status === 'pending' ? h('span', { class: 'badge warn' }, t('claim_pending'))
      : [claim.status === 'rejected' && h('p', { class: 'err' }, t('claim_rejected') + (claim.reject_reason ? ': ' + claim.reject_reason : '')), open, form]);
}

// ---------- заявка ----------
export async function booking(trainerId, venueId) {
  const loc = getLoc();
  const [x, near, chosen] = await Promise.all([get('/trainers/' + trainerId), get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 50, limit: 200 }), venueId ? get('/venues/' + venueId) : null]);
  const venues = near.filter(bookable);
  if (chosen && bookable(chosen) && !venues.some((v) => v.id === chosen.id)) venues.unshift(chosen);
  const nextDay = new Date(Date.now() + 2 * 864e5); nextDay.setHours(18, 0, 0, 0);
  const local = new Date(nextDay.getTime() - nextDay.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

  const sport = h('select', null, x.sports.map((s) => h('option', { value: s }, sportLabel(s))));
  const venue = h('select', null, h('option', { value: '' }, t('no_venue')), venues.filter((v) => v.sports.some((s) => x.sports.includes(s))).slice(0, 60).map((v) => h('option', { value: v.id, selected: chosen && v.id === chosen.id }, `${v.name} · ${priceText(v)}`)));
  const when = h('input', { type: 'datetime-local', value: local });
  const dur = h('select', null, [30, 45, 60, 90, 120].map((m) => h('option', { value: m, selected: m === 60 }, `${m} ${t('min')}`)));
  const level = dropdown([['beginner', t('lv_beginner')], ['intermediate', t('lv_intermediate')], ['advanced', t('lv_advanced')]], state.me?.level || 'beginner');
  const weeks = h('select', null, [1, 2, 4, 8, 12, 26].map((w) => h('option', { value: w }, w === 1 ? t('once') : `${t('weekly')} · ${w} ${t('weeks_n')}`)));
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    if (!when.value) throw new Error(t('pick_time'));
    const r = await post('/requests', { trainer_id: +trainerId, venue_id: venue.value ? +venue.value : null, sport: sport.value, start_at: new Date(when.value).toISOString(), duration_min: +dur.value, weeks: +weeks.value, level: level.get() || undefined });
    toast(t('request_sent'));
    location.hash = '#/request/' + r.id;
  }) }, t('send_request'));
  return h('div', null, topbar(t('booking'), '#/trainer/' + trainerId),
    h('div', { class: 'card row' }, h('div', { class: 'avatar' }, initials(x.name)), h('div', { class: 'grow' }, h('div', { class: 'title' }, x.name), h('div', { class: 'muted small' }, money(x.price_cents, x.currency) + ' / ' + t('hour')))),
    h('div', { class: 'card' }, field(t('sport'), sport), field(t('venue'), venue), field(t('datetime'), when), field(t('duration'), dur), field(t('repeat'), weeks), h('label', { class: 'f' }, t('level_label')), level,
      x.client_gender !== 'any' && h('p', { class: 'badge warn', style: 'white-space:normal' }, t('cg_' + x.client_gender)), h('p', { class: 'muted small' }, t('flow_hint'))),
    h('div', { class: 'btns' }, btn));
}

export async function review(instanceId) {
  let stars = 5; const tags = new Set();
  const text = h('textarea', { placeholder: t('review_ph'), maxlength: 1000 });
  const starsEl = h('div', { class: 'stars' });
  const drawStars = () => starsEl.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h('button', { class: n <= stars ? 'on' : '', 'aria-label': n, onClick: () => { stars = n; drawStars(); } }, '★')));
  drawStars();
  const tagsEl = h('div', { class: 'chips' });
  const drawTags = () => tagsEl.replaceChildren(...['punctual', 'professional', 'friendly', 'clean', 'convenient'].map((k) => h('button', { class: 'chip' + (tags.has(k) ? ' on' : ''), onClick: () => { tags.has(k) ? tags.delete(k) : tags.add(k); drawTags(); } }, t('tag_' + k))));
  drawTags();
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    await post('/reviews', { instance_id: +instanceId, stars, tags: [...tags], text: text.value });
    toast(t('review_thanks'));
    location.hash = '#/schedule';
  }) }, t('send_review'));
  return h('div', null, topbar(t('review_title'), '#/schedule'), h('div', { class: 'card' }, starsEl, tagsEl, field(t('comment'), text), h('p', { class: 'muted small' }, t('review_moderated'))), h('div', { class: 'btns' }, btn));
}
