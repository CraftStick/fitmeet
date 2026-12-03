// Маленькая карта на главной: ближайшие места и карточка ближайшего занятия поверх.
import { h, icon } from './ui.js';
import { t } from './i18n.js';
import { coverEl } from './cover.js';

export function miniMap(loc, venues, foot) {
  const el = h('div', { class: 'mmap' });
  const box = h('div', { class: 'mapcard' }, el,
    h('a', { class: 'expand', href: '#/search/map', 'aria-label': t('h_q_map') }, icon('expand')),
    foot && h('a', { class: 'mapfoot', href: foot.href }, coverEl(foot.venue, 'thumb'), h('div', { class: 'grow' }, h('b', { class: 'clip' }, foot.title), h('div', { class: 'muted small clip' }, foot.text))));
  let tries = 0;
  const start = () => {
    if (!el.isConnected) { if (++tries < 50) setTimeout(start, 100); return; }
    if (!window.L) return;
    const map = L.map(el, { attributionControl: false, zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false });
    map.setView([loc.lat, loc.lon], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const points = venues.slice(0, 4);
    for (const v of points) {
      const pin = h('div', { class: 'pin' }, coverEl(v, 'thumb'));
      L.marker([v.lat, v.lon], { icon: L.divIcon({ html: pin, className: 'pinwrap', iconSize: [44, 50], iconAnchor: [22, 50] }), title: v.name })
        .addTo(map).on('click', () => (location.hash = '#/venue/' + v.id));
    }
    map.invalidateSize();
    if (points.length) map.fitBounds(L.latLngBounds([[loc.lat, loc.lon], ...points.map((v) => [v.lat, v.lon])]), { paddingTopLeft: [36, 60], paddingBottomRight: [36, 100], maxZoom: 15 });
  };
  setTimeout(start, 0);
  return box;
}
