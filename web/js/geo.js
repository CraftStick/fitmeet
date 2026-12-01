// Адреса: поиск и обратный поиск через OpenStreetMap Nominatim (без ключа, до 1 запроса в секунду).
import { locale } from './i18n.js';
import { h, run, toast, icon } from './ui.js';
import { t } from './i18n.js';

const NOM = 'https://nominatim.openstreetmap.org';
const lang = () => `accept-language=${locale()}`;

function shortLabel(a, fallback) {
  const street = [a.road || a.pedestrian || a.footway || a.park, a.house_number].filter(Boolean).join(' ');
  const city = a.city || a.town || a.village || a.municipality || a.suburb || a.county;
  return [street, city].filter(Boolean).join(', ') || fallback;
}

export async function geocode(q) {
  const r = await fetch(`${NOM}/search?format=jsonv2&limit=5&addressdetails=1&${lang()}&q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(t('geo_failed'));
  return (await r.json()).map((x) => ({ label: shortLabel(x.address || {}, x.display_name), full: x.display_name, lat: +x.lat, lon: +x.lon }));
}

export async function reverse(lat, lon) {
  try {
    const r = await fetch(`${NOM}/reverse?format=jsonv2&zoom=18&addressdetails=1&${lang()}&lat=${lat}&lon=${lon}`);
    const x = await r.json();
    return { label: shortLabel(x.address || {}, x.display_name || ''), lat, lon };
  } catch {
    return { label: '', lat, lon };
  }
}

export function position() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(t('loc_denied')));
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }), () => reject(new Error(t('loc_denied'))), { timeout: 10000 });
  });
}

// Поле адреса: ввод с подсказками или кнопка «Определить автоматически».
// get() возвращает {label, lat, lon}; если пользователь ввёл адрес, но не выбрал подсказку, ищет сам.
export function addressPicker({ value = '', point = null, placeholder = '', onPick = () => {} }) {
  let chosen = point; // {label, lat, lon}
  const input = h('input', { value, placeholder: placeholder || t('address_search_ph'), autocomplete: 'off', enterkeyhint: 'search' });
  const list = h('div', { class: 'suggest' });
  let timer, seq = 0;

  const pick = (p) => { chosen = p; input.value = p.label; list.replaceChildren(); onPick(p); };
  async function search() {
    const q = input.value.trim();
    if (q.length < 3) { list.replaceChildren(); return; }
    const my = ++seq;
    try {
      const rows = await geocode(q);
      if (my !== seq) return;
      list.replaceChildren(...(rows.length ? rows.map((p) => h('button', { type: 'button', class: 'sug', onClick: () => pick(p) }, h('b', null, p.label), h('span', { class: 'muted small' }, p.full))) : [h('div', { class: 'muted small', style: 'padding:10px 14px' }, t('address_not_found'))]));
    } catch { /* подсказки необязательны */ }
  }
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => { chosen = null; clearTimeout(timer); timer = setTimeout(search, 700); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); search(); } });

  const auto = h('button', { type: 'button', class: 'btn ghost sm', onClick: () => run(auto, async () => {
    const pos = await position();
    pick(await reverse(pos.lat, pos.lon));
  }) }, icon('pin'), t('detect_auto'));

  return {
    el: h('div', null, input, list, h('div', { style: 'margin-top:10px' }, auto)),
    async get() {
      if (chosen) return chosen;
      const q = input.value.trim();
      if (!q) throw new Error(t('address_required'));
      const rows = await geocode(q);
      if (!rows.length) throw new Error(t('address_not_found'));
      chosen = rows[0]; input.value = chosen.label;
      return chosen;
    },
  };
}
