// Выбор времени кнопками: лента на две недели и свободные часы тренера в выбранный день.
import { get } from './api.js';
import { t, locale } from './i18n.js';
import { h } from './ui.js';

const DAYS = 14;

export function slotPicker(trainerId, params, initialStart) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const days = Array.from({ length: DAYS }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  let day = null, picked = null, seq = 0;
  const cache = new Map();
  const strip = h('div', { class: 'daystrip' });
  const times = h('div', { class: 'slots', 'aria-live': 'polite' });
  const fmt = (o, d) => new Intl.DateTimeFormat(locale(), o).format(d);

  const load = (i) => {
    if (!cache.has(i)) {
      const to = new Date(days[i].getFullYear(), days[i].getMonth(), days[i].getDate() + 1);
      const p = get(`/trainers/${trainerId}/slots`, { ...params(), from: days[i].toISOString(), to: to.toISOString() });
      cache.set(i, p);
      p.catch(() => cache.delete(i));
    }
    return cache.get(i);
  };

  const drawDays = () => strip.replaceChildren(...days.map((d, i) => h('button', { type: 'button', class: 'daybtn' + (i === day ? ' on' : ''), 'aria-pressed': String(i === day), onClick: () => show(i) },
    h('small', null, fmt({ weekday: 'short' }, d)), h('b', null, String(d.getDate())), h('small', null, fmt({ month: 'short' }, d).replace('.', '')))));

  function drawTimes(list, unavailable = false) {
    const note = unavailable ? 'slot_unavailable' : !list.length ? 'no_free_time' : null;
    times.replaceChildren(...(note ? [h('p', { class: 'muted small', style: 'margin:0' }, t(note))] : []),
      ...list.map((iso) => h('button', { type: 'button', class: 'chip slot' + (iso === picked ? ' on' : ''), 'aria-pressed': String(iso === picked), onClick: () => { picked = iso; drawTimes(list); } }, fmt({ hour: '2-digit', minute: '2-digit' }, new Date(iso)))));
  }

  const message = (text, cls = 'muted small') => times.replaceChildren(h('p', { class: cls, style: 'margin:0' }, text));

  async function show(i, preferredStart) {
    const mine = ++seq;
    picked = null; day = i; drawDays(); message(t('loading_slots'));
    strip.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    try {
      const list = await load(i);
      if (mine === seq) {
        picked = list.find((iso) => Date.parse(iso) === preferredStart) || null;
        drawTimes(list, preferredStart !== undefined && !picked);
      }
    } catch (e) { if (mine === seq) { picked = null; message(e.message, 'err'); } }
  }

  // При открытии ищем ближайший день со слотами; после смены параметров сохраняем выбранный день.
  async function refresh(preferredStart) {
    cache.clear();
    const mine = ++seq;
    if (day !== null) return show(day);
    message(t('loading_slots')); drawDays();
    for (let i = 0; i < DAYS; i++) {
      let list;
      try { list = await load(i); } catch { break; }
      if (mine !== seq) return;
      if (list.length) return show(i, preferredStart);
    }
    if (mine === seq) show(0, preferredStart);
  }

  const preferredDay = initialStart && new Date(initialStart).toDateString();
  const index = days.findIndex((d) => d.toDateString() === preferredDay);
  if (index >= 0) show(index, initialStart);
  else refresh(initialStart || undefined);
  return { el: h('div', { class: 'slotpick' }, strip, times), get: () => picked, refresh };
}
