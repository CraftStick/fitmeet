import { get, post } from '../api.js';
import { t } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, money, cash, statusBadge } from '../ui.js';
import { state } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
const REASONS = ['reason_photo', 'reason_docs', 'reason_dup', 'reason_wrong_place', 'reason_rules'];

export async function admin(tab = 'venues') {
  const head = topbar(t('admin_title'), '#/profile');
  if (!state.me?.is_admin) return h('div', null, head, empty(t('admin_only')));
  if (!['venues', 'trainers', 'claims', 'reviews', 'payouts', 'visits'].includes(tab)) tab = 'venues';
  const tabs = chips([['venues', t('q_venues')], ['trainers', t('q_trainers')], ['claims', t('q_claims')], ['reviews', t('q_reviews')], ['payouts', t('q_payouts')], ['visits', t('q_visits')]], tab, (k) => (location.hash = '#/admin/' + k));
  const body = h('div');
  if (tab === 'visits') body.append(await visits());
  else body.append(...(await queue(tab)));
  const maint = h('button', { class: 'btn ghost sm', onClick: () => run(maint, async () => { const r = await post('/admin/maintenance/run'); toast(t('maint_done').replace('{a}', r.expired).replace('{b}', r.done)); }) }, t('run_maintenance'));
  return h('div', null, head, tabs, body, h('div', { class: 'sep' }), maint);
}

async function queue(kind) {
  // во вкладке «Отзывы» две очереди: о тренерах и о площадках
  const kinds = kind === 'reviews' ? ['reviews', 'venue_reviews'] : [kind];
  const found = await Promise.all(kinds.map(async (k) => (await get('/admin/queue/' + k)).map((it) => moderationCard(k, it))));
  const cards = found.flat();
  return cards.length ? cards : [empty(t('queue_empty'))];
}

function moderationCard(kind, it) {
  const reason = h('input', { placeholder: t('reason_ph'), maxlength: 160 });
  const chipRow = h('div', { class: 'chips', style: 'margin-top:8px' }, REASONS.map((k) => h('button', { class: 'chip', onClick: () => (reason.value = t(k)) }, t(k))));
  const rejectBox = h('div', { hidden: true }, chipRow, reason);
  const pub = h('button', { class: 'btn', disabled: kind === 'trainers' && !it.verified_personally, onClick: () => run(pub, async () => { await post(`/admin/moderation/${kind}/${it.id}`, { action: 'publish' }); toast(t(kind === 'payouts' ? 'po_paid' : 'published')); rerender(); }) }, kind === 'claims' ? t('claim_approve') : kind === 'payouts' ? t('po_mark_paid') : t('publish'));
  const rej = h('button', { class: 'btn danger', onClick: () => {
    if (rejectBox.hidden) { rejectBox.hidden = false; return; }
    run(rej, async () => { if (!reason.value.trim()) throw new Error(t('reason_required')); await post(`/admin/moderation/${kind}/${it.id}`, { action: 'reject', reason: reason.value.trim() }); toast(t('rejected')); rerender(); });
  } }, t('reject'));
  let title, sub;
  if (kind === 'venues') { title = it.name; sub = [t('vt_' + it.type), it.address, it.price_cents ? money(it.price_cents, it.currency) : null, it.sports.map((s) => t('sport_' + s)).join(', ')].filter(Boolean).join(' · '); }
  else if (kind === 'trainers') { title = it.name; sub = `${it.sports.map((s) => t('sport_' + s)).join(', ')} · ${money(it.price_cents)}`; }
  else if (kind === 'claims') { title = it.venue_name; sub = [it.venue_address, `${it.user_name} · ${it.user_phone}`, it.note].filter(Boolean).join(' · '); }
  else if (kind === 'payouts') { title = `${cash(it.amount_cents, it.currency)} · ${it.user_name}`; sub = `${it.user_phone} · ${t('po_m_' + it.method)} •• ${it.last4}`; }
  else if (kind === 'venue_reviews') { title = `${it.venue_name} · ${'★'.repeat(it.stars)}`; sub = `${(it.tags || []).map((k) => t('tag_' + k)).join(', ')} ${it.text || ''}`; }
  else { title = '★'.repeat(it.stars); sub = `${(it.tags || []).map((k) => t('tag_' + k)).join(', ')} ${it.text || ''}`; }
  const extra = [];
  if (kind === 'venues' || kind === 'trainers') {
    const partner = h('input', { placeholder: t('courier_ph') });
    const assign = h('button', { class: 'btn ghost sm', onClick: () => run(assign, async () => { await post('/admin/visits', { target_type: kind === 'venues' ? 'venue' : 'trainer', target_id: it.id, courier_partner: partner.value.trim() }); toast(t('visit_assigned')); rerender(); }) }, t('assign_visit'));
    extra.push(h('div', { class: 'row visit-fields', style: 'margin-top:10px' }, h('div', { class: 'grow' }, partner), assign));
  }
  return h('div', { class: 'card' }, h('div', { class: 'row between' }, h('div', { class: 'title' }, title), it.verified_personally ? h('span', { class: 'badge lime' }, '✓ ' + t('verified')) : h('span', { class: 'badge warn' }, t('st_pending'))),
    h('div', { class: 'muted small' }, sub), extra, rejectBox, h('div', { class: 'btns two moderation-actions' }, pub, rej));
}

async function visits() {
  const rows = await get('/admin/visits');
  if (!rows.length) return empty(t('no_visits'));
  return h('div', null, rows.map((v) => {
    const done = h('button', { class: 'btn sm', onClick: () => run(done, async () => { await post(`/admin/visits/${v.id}/result`, { result: 'done' }); toast(t('visit_done')); rerender(); }) }, t('visit_pass'));
    const fail = h('button', { class: 'btn danger sm', onClick: () => run(fail, async () => { await post(`/admin/visits/${v.id}/result`, { result: 'rejected' }); toast(t('rejected')); rerender(); }) }, t('visit_fail'));
    return h('div', { class: 'card' }, h('div', { class: 'title' }, `${t('as_' + (v.target_type === 'venue' ? 'venue' : 'trainer'))} #${v.target_id}`), h('div', { class: 'muted small' }, v.courier_partner), h('div', { class: 'btns two moderation-actions' }, done, fail));
  }));
}
