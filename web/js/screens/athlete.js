import { internationalPhone, countryFlag } from '../phone.js';
import { auth, get, post, patch } from '../api.js';
import { t, setLocale, locale, LOCALES } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, seg, money, initials, hhmm, fmtDateTime, statusBadge, icon, expText, searchSelect, goReplace, infoSheet, avatarEl, ratingEl } from '../ui.js';
import { coverEl } from '../cover.js';
import { slotPicker } from '../slots.js';
import { addressPicker, reverse } from '../geo.js';
import { state, loadMe, hasRole, getLoc, setLoc, SPORTS } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));

// ---------- вход ----------
export function login() {
  let phone = '', step = 1, devCode = '';
  const box = h('div');
  function draw() {
    const err = h('div', { class: 'err' });
    const phoneIn = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', value: phone, placeholder: t('phone_placeholder') });
    const flag = h('span', { class: 'phone-flag', 'aria-hidden': true }, countryFlag(phone));
    phoneIn.addEventListener('input', () => { flag.textContent = countryFlag(phoneIn.value); });
    const codeIn = h('input', { class: 'otp', inputmode: 'numeric', maxlength: 4, autocomplete: 'one-time-code', value: devCode, placeholder: '••••' });
    const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
      err.textContent = '';
      if (step === 1) {
        phone = internationalPhone(phoneIn.value);
        const r = await post('/auth/otp/request', { phone });
        devCode = r.dev_code || '';
        step = 2; draw();
      } else {
        const tok = await post('/auth/otp/verify', { phone, code: codeIn.value.trim() });
        auth.set({ access_token: tok.access_token, refresh_token: tok.refresh_token });
        state.me = null;
        location.hash = '#/home';
        rerender();
      }
    }) }, step === 1 ? t('get_code') : t('sign_in'));
    box.replaceChildren(
      h('div', { class: 'authform' },
        step === 1 ? [field(t('phone'), h('span', { class: 'phone-field' }, flag, phoneIn))]
          : [h('p', null, t('code_sent').replace('{p}', phone)), devCode && h('p', { class: 'badge lime' }, t('dev_code') + ': ' + devCode), field(t('code'), codeIn)],
        err, h('div', { class: 'btns' }, btn, step === 2 && h('button', { class: 'btn dark', onClick: () => { step = 1; draw(); } }, t('change_phone')))),
    );
    (step === 1 ? phoneIn : codeIn).addEventListener('keydown', (e) => e.key === 'Enter' && btn.click());
  }
  draw();
  return h('div', { class: 'auth' },
    h('div', { class: 'auth-lead' },
      h('div', { class: 'brand' }, h('img', { src: '/icons/icon.svg', alt: '', width: 38, height: 38 }), 'FitMeet'),
      h('h1', null, t('login_title')), h('p', { class: 'authfoot' }, t('login_footer')),
      h('img', { class: 'auth-art', src: '/icons/court.svg', alt: '', width: 320, height: 280 })),
    h('section', { class: 'auth-panel' }, h('h2', null, t('sign_in')), box));
}

export function onboarding() {
  const name = h('input', { autocomplete: 'name', placeholder: t('name_ph'), value: state.me?.name || '' });
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    if (name.value.trim().length < 2) throw new Error(t('name_required'));
    await patch('/me', { name: name.value.trim(), locale: locale() });
    await loadMe();
    location.hash = '#/home';
  }) }, t('continue'));
  return h('div', null,
    h('h1', null, t('welcome')), h('p', { class: 'muted' }, t('welcome_text')),
    h('div', { class: 'card' }, field(t('name'), name), btn));
}

// ---------- поиск ----------
let filtersOpen = false;
const synced = new Set(); // районы, которые уже подгрузили из OpenStreetMap в этой сессии
const filters = { sport: '', radius: 5, place: '', price: '', tplace: '', tlevel: '', at: null }; // at: площадка, для которой ищем тренера
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const sportLabel = (s) => t('sport_' + s);

export async function search(tab = 'trainers') {
  const root = h('div');
  const loc = getLoc();
  const head = h('div');
  const list = h('div');
  const address = h('span', { class: 'locline' }, icon('pin'), loc.label || t('loc_unnamed'));
  if (!loc.label && loc.lat !== 52.52) {
    reverse(loc.lat, loc.lon).then(({ label }) => {
      const current = getLoc();
      if (!label || current.lat !== loc.lat || current.lon !== loc.lon) return;
      setLoc({ ...current, label });
      address.replaceChildren(icon('pin'), label);
    }).catch(() => {});
  }

  const sportSel = searchSelect(SPORTS.map((k) => [k, sportLabel(k)]), filters.sport, { allLabel: t('all_sports'), onPick: (v) => { filters.sport = v; if (filters.at) { filters.at = null; rerender(); } else draw(); } });
  // Панель фильтров: сначала радиус поиска (с пояснением), затем остальные фильтры
  const PRESETS = [3, 5, 10, 25];
  const MAX_KM = 25;
  const kmIn = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 2, placeholder: '—', value: PRESETS.includes(filters.radius) ? '' : filters.radius, 'aria-label': t('radius_other') });
  const kmField = h('label', { class: 'kmfield' + (PRESETS.includes(filters.radius) ? '' : ' on') }, h('span', { class: 'kmlab' }, t('radius_other')), kmIn, h('span', { class: 'kmunit' }, t('km')));
  kmIn.addEventListener('input', () => { let d = kmIn.value.replace(/\D/g, '').slice(0, 2); if (+d > MAX_KM) d = String(MAX_KM); kmIn.value = d; });
  kmIn.addEventListener('change', () => { const v = Math.round(+kmIn.value); if (v >= 1 && v <= MAX_KM && v !== filters.radius) { filters.radius = v; rerender(); } else kmIn.value = PRESETS.includes(filters.radius) ? '' : filters.radius; });
  kmIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); kmIn.blur(); } });
  const radiusBlock = h('div', { class: 'radiusblock' },
    h('div', { class: 'flabel' }, t('radius_label')),
    h('div', { class: 'chips', style: 'margin-bottom:16px' }, PRESETS.map((r) => h('button', { type: 'button', class: 'chip' + (filters.radius === r ? ' on' : ''), onClick: () => { filters.radius = r; rerender(); } }, `${r} ${t('km')}`)), kmField,
      h('button', { type: 'button', class: 'infobtn', 'aria-label': t('radius_info_title'), onClick: () => infoSheet(t('radius_info_title'), t('radius_hint').replace('{loc}', loc.label || t('loc_unnamed')).replace('{max}', MAX_KM)) }, icon('info'))));
  const filterBlock = (groups) => {
    const active = groups.filter(([k]) => filters[k]).length + (filters.radius !== 5 ? 1 : 0);
    const panel = h('div', { class: 'fpanel', hidden: !filtersOpen }, radiusBlock,
      groups.map(([k, opts, label]) => h('div', { class: 'fgroup' }, h('div', { class: 'flabel' }, label), chips(opts, filters[k], (v) => { filters[k] = v; rerender(); }))));
    const toggle = h('button', { class: 'iconbtn' + (active ? ' on' : ''), 'aria-label': t('filters'), 'aria-expanded': String(filtersOpen), onClick: () => { filtersOpen = !filtersOpen; panel.hidden = !filtersOpen; toggle.setAttribute('aria-expanded', String(filtersOpen)); } },
      icon('sliders'), active ? h('span', { class: 'dot' }, String(active)) : null);
    return { toggle, panel };
  };
  const placeGroup = ['place', [['', t('any_place')], ['indoor', t('indoor')], ['outdoor', t('outdoor')]], t('f_place')];
  const fb = tab === 'trainers'
    ? filterBlock([['tplace', placeGroup[1], t('f_trainer_place')]])
    : filterBlock([placeGroup, ['price', [['', t('any_price')], ['free', t('free_only')], ['paid', t('paid_only')]], t('f_price')]]);

  head.append(
    h('h1', null, t('search_title')),
    h('div', { style: 'margin-bottom:10px' }, address),
    seg([['trainers', t('trainers')], ['venues', t('venues')], ['map', t('map')]], tab, (k) => (location.hash = '#/search/' + k)),
    h('div', { class: 'row filterrow' }, h('div', { class: 'grow' }, sportSel), fb.toggle),
    fb.panel,
    tab === 'trainers' && filters.at ? h('button', { type: 'button', class: 'chip on atchip', onClick: () => { filters.at = null; filters.sport = ''; rerender(); } },
      `${filters.at.name}: ${filters.at.sports.map(sportLabel).join(', ')} ✕`) : '',
    h('p', { class: 'muted small', style: 'margin:2px 0 12px' }, t(tab === 'trainers' ? 'search_hint_trainers' : tab === 'venues' ? 'search_hint_venues' : 'search_hint_map')),
  );
  const osmNote = h('div', { class: 'osmnote', hidden: true });
  // Постраничная догрузка: не просим у API больше 300 объектов и не теряем хвост выдачи.
  const PAGE = 30, MAX = 300;
  let loaded = [], exhausted = false, loadedKey = '';
  async function load(key, path, params) {
    if (key !== loadedKey) { loaded = []; exhausted = false; loadedKey = key; }
    if (exhausted) return loaded;
    const batch = await get(path, { ...params, limit: Math.min(PAGE, MAX - loaded.length), offset: loaded.length });
    loaded.push(...batch);
    if (batch.length < PAGE || loaded.length >= MAX) exhausted = true;
    return loaded;
  }
  const more = () => (exhausted ? [] : [h('button', { class: 'btn ghost', onClick: (e) => run(e.currentTarget, draw) }, t('show_more'))]);
  root.append(head, osmNote, list);

  async function draw() {
    const base = { lat: loc.lat, lon: loc.lon, radius_km: filters.radius, sport: filters.sport || undefined };
    if (tab === 'trainers') {
      const params = { ...base, place: filters.tplace || undefined, for_gender: state.me?.gender || undefined };
      const found = await load('t|' + JSON.stringify([params, filters.at]), '/trainers', params);
      const at = filters.at;
      const rows = found.filter((x) => x.id !== state.me.id && (!at || fits(x, at)));
      list.replaceChildren(...(rows.length ? rows.map(trainerRow) : [empty(t('no_trainers'), t('no_results_hint'))]), ...more());
    } else if (tab === 'venues') {
      const params = { ...base, indoor: filters.place ? filters.place === 'indoor' : undefined, free: filters.price ? filters.price === 'free' : undefined };
      const rows = await load('v|' + JSON.stringify(params), '/venues', params);
      list.replaceChildren(
        ...((hasRole('venue') || state.me?.is_admin) ? [h('button', { class: 'btn dark', style: 'margin-bottom:12px', onClick: () => (location.hash = '#/add-street-venue') }, '+ ' + t('add_street'))] : []),
        ...(rows.length ? rows.map(venueRow) : [empty(t('no_venues'), t('no_results_hint'))]),
        ...more());
    } else {
      const rows = await get('/venues', { ...base, limit: 300, indoor: filters.place ? filters.place === 'indoor' : undefined, free: filters.price ? filters.price === 'free' : undefined });
      drawMap(list, rows, loc);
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
      if (r.imported > 0 && root.isConnected) { loadedKey = ''; draw(); }
    } catch {
      osmNote.replaceChildren(h('span', null, t('osm_failed')), h('button', { class: 'chip', onClick: sync }, t('retry')));
    }
  }
  await draw();
  sync();
  return root;
}

function drawMap(list, venues, loc) {
  if (!window.L) { list.replaceChildren(empty(t('map_unavailable'))); return; }
  const el = h('div', { class: 'map' });
  list.replaceChildren(el, venues.length ? h('div', { class: 'legend' }, h('span', null, h('i', { class: 'lg on' }), t('legend_ok')), h('span', null, h('i', { class: 'lg' }), t('legend_osm'))) : empty(t('no_venues'), t('no_results_hint')));
  const map = L.map(el).setView([loc.lat, loc.lon], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>' }).addTo(map);
  L.circleMarker([loc.lat, loc.lon], { radius: 8, color: cssVar('--dark'), fillColor: cssVar('--accent'), fillOpacity: 1 }).addTo(map).bindTooltip(t('you_are_here'));
  for (const v of venues) {
    const pop = h('div', null, h('b', null, v.name), h('div', null, priceText(v)), h('a', { href: '#/venue/' + v.id }, t('details') + ' →'));
    L.circleMarker([v.lat, v.lon], { radius: 9, weight: 2, color: '#fff', fillColor: unclaimed(v) ? '#8E8B99' : cssVar('--dark'), fillOpacity: 0.95 }).addTo(map).bindPopup(pop);
  }
  requestAnimationFrame(() => {
    if (!el.isConnected) { map.remove(); return; }
    map.invalidateSize();
    if (venues.length) map.fitBounds(L.latLngBounds([[loc.lat, loc.lon], ...venues.map((v) => [v.lat, v.lon])]).pad(0.2), { maxZoom: 15 });
  });
}

const dist = (d) => (d == null ? '' : `${t('from_you')} ${d < 10 ? d.toFixed(1) : Math.round(d)} ${t('km')}`);

function trainerRow(x) {
  return h('a', { class: 'card', href: '#/trainer/' + x.id },
    h('div', { class: 'row' }, avatarEl(x.name, x.id, x.avatar_v, 'portrait'),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, x.name),
        h('div', { class: 'muted small' }, x.sports.map(sportLabel).join(' · ')),
        x.bio && h('div', { class: 'muted small trainer-bio' }, x.bio),
        ratingEl(x) || h('div', { class: 'muted small' }, t('no_reviews'))),
      h('div', { style: 'text-align:right' }, h('div', { class: 'price' }, money(x.price_cents, x.currency)), h('div', { class: 'muted small' }, dist(x.distance_km)))));
}

// Объект из OpenStreetMap, у которого ещё нет подтверждённого владельца (уличные бесплатные бронируются без владельца).
export const unclaimed = (v) => v.source === 'osm' && !v.has_owner && v.type !== 'free_outdoor';
const bookable = (v) => !unclaimed(v);
export const priceText = (v) => (v.price_known === false ? t('price_unknown') : v.price_cents ? money(v.price_cents, v.currency) : t('free'));

function venueRow(v) {
  return h('a', { class: 'card', href: '#/venue/' + v.id },
    h('div', { class: 'row' }, coverEl(v, 'thumb'),
      h('div', { class: 'grow' }, h('div', { class: 'title' }, v.name), h('div', { class: 'muted small' }, [t('vt_' + v.type), v.address].filter(Boolean).join(' · ')), v.reviews_count > 0 && h('div', null, ratingEl(v)), v.verified_personally && h('span', { class: 'badge lime', style: 'margin-top:6px' }, '✓ ' + t('verified')), unclaimed(v) && h('span', { class: 'badge', style: 'margin-top:6px' }, t('unclaimed'))),
      h('div', { style: 'text-align:right' }, h('div', { class: v.price_known === false ? 'muted small' : 'price' }, priceText(v)), h('div', { class: 'muted small' }, dist(v.distance_km)))));
}

// ---------- карточки ----------
export function slotsView(slots, note) {
  if (!slots.length) return h('p', { class: 'muted small' }, t('no_slots'));
  const byDay = {};
  slots.forEach((s) => (byDay[s.weekday] ||= []).push(`${hhmm(s.start_min)}–${hhmm(s.end_min)}`));
  const hours = Object.values(byDay).map((ranges) => ranges.sort().join(', '));
  if (hours.length === 7 && hours.every((value) => value === hours[0])) {
    return h('div', null, h('dl', { class: 'kv' }, h('dt', null, t('daily')), h('dd', null, hours[0])), note && h('p', { class: 'muted small' }, note));
  }
  return h('div', null, h('dl', { class: 'kv' }, Object.keys(byDay).sort().map((d) => [h('dt', null, t('wd_' + d)), h('dd', null, byDay[d].join(', '))])), note && h('p', { class: 'muted small' }, note));
}

// Кнопка «Написать»: открывает (или создаёт) диалог с пользователем.
export function writeButton(userId, label = t('write_trainer')) {
  const b = h('button', { class: 'btn ghost', onClick: () => run(b, async () => { const c = await post('/chats', { user_id: +userId }); location.hash = '#/chat/' + c.id; }) }, icon('chat'), label);
  return b;
}

// Подходит ли тренер к площадке, для которой его ищут: общий вид спорта и согласен на зал / улицу
const fits = (x, at) => !!at && x.sports.some((s) => at.sports.includes(s)) && x.places.includes(at.place);

const REVIEW_TAGS = ['punctual', 'professional', 'friendly', 'clean', 'convenient'];
const PLACE_TAGS = ['clean', 'convenient', 'equipment', 'coating', 'lighting', 'showers', 'spacious', 'crowded'];

function reviewList(reviews) {
  if (!reviews.length) return h('p', { class: 'muted' }, t('no_reviews'));
  const known = [...REVIEW_TAGS, ...PLACE_TAGS];
  return reviews.map((r) => h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('b', { class: 'gold', 'aria-label': `${r.stars}/5` }, '★'.repeat(r.stars), h('span', { class: 'nostar' }, '★'.repeat(5 - r.stars))), h('span', { class: 'muted small' }, new Date(r.created_at + 'Z').toLocaleDateString(locale()))),
    r.text && h('p', { style: 'margin:6px 0 0' }, r.text),
    r.tags.length > 0 && h('div', { class: 'rtags' }, r.tags.filter((k) => known.includes(k)).map((k) => h('span', { class: 'badge' }, t('tag_' + k))))));
}

// Только ограничения тренера: «Со всеми» пишем, лишь когда их нет ни по полу, ни по уровню.
function withWhom(x) {
  const limits = [x.client_gender !== 'any' && t('cg_' + x.client_gender), x.levels.length < 3 && x.levels.map((l) => t('lv_' + l)).join(', ')].filter(Boolean);
  return limits.join(' · ') || t('cg_any');
}

export async function trainerCard(id) {
  const [x, reviews, slots] = await Promise.all([get('/trainers/' + id), get(`/trainers/${id}/reviews`), get('/availability', { owner_type: 'trainer', owner_id: id })]);
  return h('div', null, topbar(x.name, '#/search'),
    h('div', { class: 'hero' }, h('div', { class: 'row' }, avatarEl(x.name, x.id, x.avatar_v, '', 'background:var(--accent);color:var(--dark)'), h('div', null, h('div', { class: 'price', style: 'color:#fff' }, money(x.price_cents, x.currency) + ' / ' + t('hour')), h('div', { class: 'muted small' }, x.sports.map(sportLabel).join(' · ')), ratingEl(x, 'onhero')))),
    x.id === state.me.id ? h('div', { class: 'btns', style: 'margin:0 0 14px' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/trainer-profile') }, t('edit_card')))
      : h('div', { class: 'btns', style: 'margin:0 0 14px' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/book/' + id + (fits(x, filters.at) && filters.at.id ? '/' + filters.at.id : '')) }, t('book')), writeButton(id)),
    x.bio && h('div', { class: 'card' }, h('p', { style: 'margin:0' }, x.bio)),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' }, h('dt', null, t('experience')), h('dd', null, expText(x.experience_months ?? x.experience_years * 12)), h('dt', null, t('radius')), h('dd', null, `${t('up_to')} ${x.radius_km} ${t('km')}`),
      h('dt', null, t('trains_at')), h('dd', null, x.places.map((p) => t(p === 'indoor' ? 'indoor' : 'outdoor')).join(', ')),
      h('dt', null, t('trains_whom')), h('dd', null, withWhom(x)))),
    h('h2', null, t('availability')), h('div', { class: 'card' }, slotsView(slots, t('slots_note'))),
    h('h2', null, `${t('reviews')} (${reviews.length})`),
    reviewList(reviews));
}

export async function venueCard(id) {
  const [v, slots, reviews, mine] = await Promise.all([get('/venues/' + id), get('/availability', { owner_type: 'venue', owner_id: id }), get(`/venues/${id}/reviews`), get(`/venues/${id}/reviews/mine`).catch(() => null)]);
  const claim = unclaimed(v) ? await get(`/venues/${id}/claim`).catch(() => ({ status: null })) : null;
  return h('div', null, topbar(v.name, '#/search/venues'),
    coverEl(v, 'banner'),
    h('div', { class: 'hero' }, h('div', { class: 'price', style: 'color:#fff' }, v.price_known === false ? t('price_unknown') : v.price_cents ? money(v.price_cents, v.currency) + ' / ' + t('hour') : t('free')), h('div', { class: 'muted' }, t('vt_' + v.type) + ' · ' + (v.indoor ? t('indoor') : t('outdoor'))), v.reviews_count > 0 && h('div', null, ratingEl(v, 'onhero')),
      v.verified_personally && h('div', { style: 'margin-top:12px' }, h('span', { class: 'badge lime' }, '✓ ' + t('verified')))),
    claim && claimBox(v, claim),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' }, v.address && [h('dt', null, t('address')), h('dd', null, v.address)], v.hours && [h('dt', null, t('hours')), h('dd', null, v.hours)], h('dt', null, t('sports')), h('dd', null, v.sports.map(sportLabel).join(', ')))),
    v.type !== 'free_outdoor' && !unclaimed(v) && [h('h2', null, t('availability')), h('div', { class: 'card' }, slotsView(slots))],
    mine?.own ? h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => (location.hash = '#/venue-form/' + id) }, t('edit_venue'))) :
    h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => {
      // ищем тренера именно для этой площадки; при записи она уже будет выбрана
      filters.sport = '';
      filters.at = { id: bookable(v) ? v.id : null, name: v.name, sports: v.sports, place: v.indoor ? 'indoor' : 'outdoor' };
      location.hash = '#/search/trainers';
    } }, t('find_trainer_here'))),
    h('h2', null, v.reviews_count ? `${t('reviews')} (${v.reviews_count})` : t('reviews')),
    mine?.can_review && h('button', { class: 'btn ghost', style: 'margin-bottom:12px', onClick: () => (location.hash = '#/venue-review/' + id) }, t('write_review')),
    mine?.status === 'pending' && h('p', null, h('span', { class: 'badge warn' }, t('review_pending'))),
    (reviews.length || (!mine?.can_review && mine?.status !== 'pending')) && reviewList(reviews),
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
  return h('div', { class: 'card' },
    h('b', null, t('unclaimed_title')), h('p', { class: 'muted', style: 'margin:6px 0 12px' }, t('unclaimed_text')),
    claim.status === 'pending' ? h('span', { class: 'badge warn' }, t('claim_pending'))
      : [claim.status === 'rejected' && h('p', { class: 'err' }, t('claim_rejected') + (claim.reject_reason ? ': ' + claim.reject_reason : '')), open, form]);
}

// ---------- заявка ----------
export async function booking(trainerId, venueId, startMillis, sportKey) {
  if (+trainerId === state.me.id) { goReplace('#/trainer/' + trainerId); return h('div'); }
  const loc = getLoc();
  const [x, near, chosen] = await Promise.all([get('/trainers/' + trainerId), get('/venues', { lat: loc.lat, lon: loc.lon, radius_km: 25, limit: 200 }), venueId ? get('/venues/' + venueId) : null]);
  const venues = near.filter(bookable);
  if (chosen && bookable(chosen)) {
    const index = venues.findIndex(v => v.id === chosen.id);
    if (index >= 0) venues.splice(index, 1);
    venues.unshift(chosen);
  }
  const usable = (v, kind) => v.sports.includes(kind) && x.places.includes(v.indoor ? 'indoor' : 'outdoor');
  const requestedSport = sportKey && decodeURIComponent(sportKey);
  const wanted = (x.sports.includes(requestedSport) && requestedSport) || (chosen && x.sports.find((k) => usable(chosen, k))) || x.sports[0];
  const sport = h('select', null, x.sports.map((k) => h('option', { value: k, selected: k === wanted }, sportLabel(k))));
  const venue = h('select');
  const fillVenues = (keep) => venue.replaceChildren(h('option', { value: '' }, t('no_venue')),
    ...venues.filter((v) => usable(v, sport.value)).slice(0, 60).map((v) => h('option', { value: v.id, selected: String(v.id) === String(keep) }, `${v.name} · ${priceText(v)}`)));
  fillVenues(chosen?.id);
  const dur = h('select', null, [30, 45, 60, 90, 120].map((m) => h('option', { value: m, selected: m === 60 }, `${m} ${t('min')}`)));
  const weeks = h('select', null, [1, 2, 4, 8, 12, 26].map((w) => h('option', { value: w }, w === 1 ? t('once') : `${t('weekly')} · ${w} ${t('weeks_n')}`)));
  // уровень берётся из профиля; предупреждаем заранее, если тренер с ним не работает
  const levelOk = x.levels.length === 3 || x.levels.includes(state.me.level);
  const hint = h('p', { class: 'muted small' });
  const drawHint = () => {
    const v = venues.find((i) => String(i.id) === venue.value);
    const approves = v && v.has_owner && v.type !== 'free_outdoor' && (v.price_cents > 0 || v.price_known === false);
    hint.textContent = t(approves ? 'flow_hint' : 'flow_hint_free');
  };
  drawHint();
  venue.addEventListener('change', drawHint);
  const requestedStart = Number(startMillis);
  const contextChanged = !!requestedStart && ((!!venueId && venue.value !== String(venueId)) || (!!requestedSport && sport.value !== requestedSport));
  const slots = slotPicker(trainerId, () => ({ venue_id: venue.value || undefined, duration_min: dur.value, weeks: weeks.value }), contextChanged ? undefined : requestedStart);
  sport.addEventListener('change', () => { fillVenues(venue.value); drawHint(); slots.refresh(); });
  for (const el of [venue, dur, weeks]) el.addEventListener('change', () => slots.refresh());
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    const start = slots.get();
    if (!start) throw new Error(t('pick_slot'));
    const r = await post('/requests', { trainer_id: +trainerId, venue_id: venue.value ? +venue.value : null, sport: sport.value, start_at: start, duration_min: +dur.value, weeks: +weeks.value });
    toast(t('request_sent'));
    goReplace('#/request/' + r.id);
  }) }, t('send_request'));
  btn.disabled = !levelOk;
  return h('div', null, topbar(t('booking'), '#/trainer/' + trainerId),
    h('div', { class: 'card row' }, avatarEl(x.name, x.id, x.avatar_v), h('div', { class: 'grow' }, h('div', { class: 'title' }, x.name), h('div', { class: 'muted small' }, money(x.price_cents, x.currency) + ' / ' + t('hour')))),
    h('div', { class: 'card' }, field(t('sport'), sport), field(t('venue'), venue), field(t('duration'), dur), field(t('repeat'), weeks),
      contextChanged && h('p', { class: 'notice' }, t('slot_context_changed')), h('label', { class: 'f' }, t('datetime')), slots.el,
      h('p', { class: 'muted small', style: 'margin:8px 0 0' }, t('slots_hint')),
      levelOk ? null : h('a', { class: 'notice', href: '#/settings' }, t('level_mismatch_hint').replace('{levels}', x.levels.map((l) => t('lv_' + l)).join(', '))),
      x.client_gender !== 'any' && h('p', { class: 'notice' }, t('cg_' + x.client_gender)), hint),
    h('div', { class: 'btns' }, btn));
}

function reviewForm({ title, tagKeys, back, send }) {
  let stars = 5; const tags = new Set();
  const text = h('textarea', { placeholder: t('review_ph'), maxlength: 1000 });
  const starsEl = h('div', { class: 'stars' });
  const drawStars = () => starsEl.replaceChildren(...[1, 2, 3, 4, 5].map((n) => h('button', { class: n <= stars ? 'on' : '', 'aria-label': n, onClick: () => { stars = n; drawStars(); } }, '★')));
  drawStars();
  const tagsEl = h('div', { class: 'chips' });
  const drawTags = () => tagsEl.replaceChildren(...tagKeys.map((k) => h('button', { class: 'chip' + (tags.has(k) ? ' on' : ''), onClick: () => { if (tags.has(k)) tags.delete(k); else if (tags.size < 6) tags.add(k); drawTags(); } }, t('tag_' + k))));
  drawTags();
  const btn = h('button', { class: 'btn', onClick: () => run(btn, async () => {
    await send({ stars, tags: [...tags], text: text.value });
    toast(t('review_thanks'));
    goReplace(back);
  }) }, t('send_review'));
  return h('div', null, topbar(title, back), h('div', { class: 'card' }, starsEl, tagsEl, field(t('comment'), text), h('p', { class: 'muted small' }, t('review_moderated'))), h('div', { class: 'btns' }, btn));
}

export async function review(instanceId) {
  return reviewForm({ title: t('review_title'), tagKeys: REVIEW_TAGS, back: '#/schedule', send: (body) => post('/reviews', { instance_id: +instanceId, ...body }) });
}

export async function venueReview(id) {
  const v = await get('/venues/' + id);
  return reviewForm({ title: v.name, tagKeys: PLACE_TAGS, back: '#/venue/' + id, send: (body) => post(`/venues/${id}/reviews`, body) });
}
