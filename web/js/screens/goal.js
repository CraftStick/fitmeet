// Экран цели недели: дуга прогресса и статистика.
import { get } from '../api.js';
import { t } from '../i18n.js';
import { h, icon, back } from '../ui.js';
import { gauge, metrics, ended, WEEKS } from '../charts.js';
import { section, inThisWeek } from './homeparts.js';

export const WEEK_GOAL = 3;

export function weekProgress(sessions) {
  const week = sessions.filter((s) => s.status !== 'cancelled' && inThisWeek(s));
  const done = week.filter(ended).length;
  return { done, planned: week.filter((s) => s.status === 'confirmed' && !ended(s)).length };
}

// Расписание спортсмена и его состоявшиеся платежи за период графиков.
export async function athleteStats() {
  const [all, wallet] = await Promise.all([
    get('/schedule', { from: new Date(Date.now() - WEEKS * 7 * 864e5).toISOString() }).catch(() => []),
    get('/wallet').catch(() => null),
  ]);
  return { sessions: all.filter((s) => s.my_party === 'athlete'), paid: (wallet?.payments?.items || []).filter((i) => i.state === 'earned') };
}

export async function goal() {
  const { sessions, paid } = await athleteStats();
  const { done, planned } = weekProgress(sessions);
  const left = Math.max(WEEK_GOAL - done, 0);
  const percent = Math.round((Math.min(done, WEEK_GOAL) / WEEK_GOAL) * 100);
  const note = h('div', { class: 'lemonnote' }, h('span', { class: 'thumbs' }, '👍'),
    h('span', { class: 'grow' }, !left ? t('g_all_done') : planned ? t('g_more_planned').replace('{p}', 100 - percent).replace('{n}', planned) : t('g_more').replace('{p}', 100 - percent)),
    h('button', { class: 'x', 'aria-label': t('close'), onClick: () => note.remove() }, icon('x')));
  return h('div', null,
    h('div', { class: 'row between' }, back('#/home'), h('a', { class: 'round plain', href: '#/search/trainers', 'aria-label': t('h_find_trainer') }, icon('plus'))),
    h('div', { class: 'goalhead' }, h('div', { class: 'muted' }, done ? t('g_great') : t('g_start')),
      h('h1', null, !left ? t('g_title_done') : percent >= 50 ? t('g_title_almost') : t('g_title_go'))),
    gauge(done, planned, WEEK_GOAL),
    h('div', { class: 'legend center' }, h('span', null, h('i', { class: 'lg v' }), `${t('g_done')}: ${done}`), h('span', null, h('i', { class: 'lg l' }), `${t('g_planned')}: ${planned}`), h('span', null, `${t('g_goal')}: ${WEEK_GOAL}`)),
    note,
    section(t('st_title'), '#/schedule', null, metrics(sessions, paid, t('st_spent'))));
}
