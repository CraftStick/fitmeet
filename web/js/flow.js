// Шкала согласования заявки: кто уже ответил и кого ждём.
import { t } from './i18n.js';
import { h } from './ui.js';

export function stepsOf(r) {
  const part = Object.fromEntries(r.participations.map((p) => [p.party, p.decision]));
  const state = (decision, isNow) => (decision === 'agreed' ? 'done' : decision === 'declined' ? 'fail' : isNow ? 'now' : 'wait');
  const confirmed = r.status === 'confirmed' || r.status === 'done';
  return [
    { key: 'sent', title: t('flow_sent'), who: r.athlete_name, state: 'done' },
    { key: 'trainer', title: t('as_trainer'), who: r.trainer_name, state: r.status === 'counter' ? 'alt' : state(part.trainer, r.status === 'sent') },
    part.venue && { key: 'venue', title: t('as_venue'), who: r.venue_name, state: state(part.venue, r.status === 'trainer_agreed') },
    { key: 'final', title: t('flow_final'), who: r.athlete_name, state: confirmed ? 'done' : state(part.athlete, r.status === 'venue_agreed' || r.status === 'counter') },
  ].filter(Boolean);
}

function headline(r, mine) {
  if (mine) return t('flow_your_turn');
  const key = { sent: 'flow_wait_trainer', trainer_agreed: 'flow_wait_venue', venue_agreed: 'flow_wait_final', counter: 'flow_wait_counter', confirmed: 'flow_confirmed', done: 'flow_done', declined: 'flow_declined', cancelled: 'flow_cancelled', expired: 'flow_expired' }[r.status];
  return key ? t(key) : '';
}

const MARK = { done: '✓', fail: '✕', alt: '↻' };

export function flowEl(r, mine) {
  const steps = stepsOf(r);
  const note = (s) => (s.key === 'sent' ? t('flow_n_sent') : s.state === 'now' && s.key === 'final' && r.status === 'counter' ? t('flow_n_counter_answer') : t('flow_n_' + s.state));
  const failed = ['declined', 'cancelled', 'expired'].includes(r.status);
  return h('div', { class: 'card flow' },
    h('div', { class: 'flowhead' + (mine ? ' mine' : failed ? ' bad' : '') }, headline(r, mine)),
    h('ol', null, steps.map((s, i) => h('li', { class: s.state },
      h('span', { class: 'node', 'aria-hidden': 'true' }, MARK[s.state] || String(i + 1)),
      h('div', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'muted small' }, s.who)),
      h('span', { class: 'flownote' }, note(s))))));
}

// Короткая полоска из отрезков для списка заявок.
export const flowBar = (r) => h('div', { class: 'flowbar', 'aria-hidden': 'true' }, stepsOf(r).map((s) => h('i', { class: s.state })));
