import { get } from '../api.js';
import { t } from '../i18n.js';
import { getLoc, SPORTS } from '../state.js';
import { h, field, topbar, fmtDate, fmtTime, cash, curSymbol, fromShown, toShown } from '../ui.js';

function localDate(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function distance(km) {
  return km < 1 ? `${Math.round(km * 1000)} ${t('m_unit')}` : `${km.toFixed(1)} ${t('km')}`;
}

export function match() {
  const day = h('input', { type: 'date', required: true, value: localDate(1), min: localDate(0), max: localDate(13) });
  const from = h('input', { type: 'time', required: true, value: '18:00' });
  const until = h('input', { type: 'time', required: true, value: '20:00' });
  const budget = h('input', { type: 'number', required: true, min: 0, step: '0.01', inputmode: 'decimal', value: toShown(5000) });
  const radius = h('input', { type: 'number', required: true, min: 1, max: 25, value: 5 });
  const sport = h('select', null, h('option', { value: '' }, t('all_sports')),
    SPORTS.map((s) => h('option', { value: s }, t('sport_' + s))));
  const out = h('div', { class: 'match-results', 'aria-live': 'polite' });
  const button = h('button', { class: 'btn', type: 'submit' }, t('match_find'));
  let version = 0;
  const busy = (on) => { button.disabled = on; button.textContent = on ? t('loading_slots') : t('match_find'); };

  function option(row) {
    const end = new Date(Date.parse(row.starts_at) + 60 * 60000).toISOString();
    return h('a', {
      class: 'card match-option',
      href: '#/book/' + row.trainer_id + '/' + row.venue_id + '/' + Date.parse(row.starts_at) + '/' + encodeURIComponent(row.sport),
    },
      h('div', { class: 'row between' }, h('span', { class: 'badge lime' }, `${fmtTime(row.starts_at)}–${fmtTime(end)}`), h('span', { class: 'price' }, cash(row.total))),
      h('div', { class: 'title' }, `${t('sport_' + row.sport)} · ${row.trainer}`),
      h('div', { class: 'muted small' }, `${row.venue} · ${distance(row.distance)} · ${fmtDate(row.starts_at)}`),
      h('div', { class: 'muted small' }, t('match_breakdown').replace('{t}', cash(row.trainer_price)).replace('{v}', row.venue_price ? cash(row.venue_price) : t('free'))));
  }

  function render(rows) {
    if (!rows.length) { out.replaceChildren(h('p', { class: 'empty' }, h('b', null, t('match_none')))); return; }
    const reasons = new Set(rows.map((r) => r.reason).filter(Boolean));
    const nodes = rows.map(option);
    if (reasons.size) {
      nodes.unshift(h('p', { class: 'notice' }, reasons.has('budget') ? t('match_alt_budget') : t('match_alt_radius')));
    }
    out.replaceChildren(...nodes);
  }

  const form = h('form', { class: 'card match-form' },
    h('p', { class: 'muted small', style: 'margin:0 0 6px' }, t('match_hint')),
    field(t('sport'), sport),
    field(t('match_day'), day),
    h('div', { class: 'match-pair' }, field(t('match_from'), from), field(t('match_until'), until)),
    h('div', { class: 'match-pair' }, field(t('match_budget') + ' (' + curSymbol() + ')', budget), field(t('search_radius') + ' (' + t('km') + ')', radius)),
    button);

  form.oninput = () => { version++; busy(false); out.replaceChildren(); };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const seq = ++version;
    const start = new Date(day.value + 'T' + from.value);
    const end = new Date(day.value + 'T' + until.value);
    if (!(day.value && from.value && until.value)) return;
    if (end - start < 60 * 60000) { out.replaceChildren(h('p', { class: 'err' }, t('match_window'))); return; }
    const { lat, lon } = getLoc();
    busy(true);
    out.replaceChildren(h('p', { class: 'muted small' }, t('loading_slots')));
    try {
      const rows = await get('/session-options', {
        lat, lon, radius: radius.value, budget: fromShown(+budget.value),
        sport: sport.value || undefined, start: start.toISOString(), end: end.toISOString(),
      });
      if (seq === version) render(rows);
    } catch (e) {
      if (seq === version) out.replaceChildren(h('p', { class: 'err' }, e.message));
    } finally {
      if (seq === version) busy(false);
    }
  };

  return h('div', null, topbar(t('match_title'), '#/home'), form, out);
}
