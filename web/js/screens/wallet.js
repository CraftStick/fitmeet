// Кошелёк: у тренера и площадки заработок и вывод, у спортсмена история платежей. Деньги в демо не настоящие.
import { get, post } from '../api.js';
import { t } from '../i18n.js';
import { h, run, toast, empty, topbar, seg, field, cash, curSymbol, toShown, fromShown, fmtDateTime, fmtDate } from '../ui.js';
import { state } from '../state.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
let tab = 'earnings', openForm = false;

const figure = (value, label) => h('div', { class: 'stat' }, h('b', null, value), h('span', null, label));
const payoutBadge = (s) => h('span', { class: 'badge ' + { processing: 'warn', paid: 'ok', rejected: 'bad' }[s] }, t('po_' + s));
const destination = (p) => `${t('po_m_' + p.method)} •• ${p.last4}`;

export async function wallet() {
  const w = await get('/wallet');
  const e = w.earnings;
  const view = e ? tab : 'payments';
  return h('div', null, topbar(t(e ? 'wallet' : 'my_payments'), '#/profile'),
    e && h('div', { class: 'roleseg' }, seg([['earnings', t('wal_earnings')], ['payments', t('my_payments')]], view, (k) => { tab = k; rerender(); })),
    view === 'earnings' ? earningsView(e, w) : paymentsView(w.payments),
    h('p', { class: 'muted small center', style: 'margin-top:16px' }, t('wal_demo')));
}

function earningsView(e, w) {
  const can = e.available_cents >= w.min_payout_cents;
  const form = payoutForm(e, w);
  form.hidden = !(openForm && can);
  const toggle = h('button', { class: 'btn', disabled: !can, onClick: () => { openForm = !openForm; form.hidden = !openForm; } }, t('po_btn'));
  return [
    h('div', { class: 'hero wallethero' }, h('div', { class: 'muted small' }, t('wal_available')), h('div', { class: 'bigsum' }, cash(Math.max(e.available_cents, 0))),
      toggle, !can && h('div', { class: 'muted small', style: 'margin-top:10px' }, t('po_min').replace('{sum}', cash(w.min_payout_cents)))),
    form,
    h('div', { class: 'card' }, h('div', { class: 'stats' }, figure(cash(e.upcoming_cents), t('wal_upcoming')), figure(cash(e.processing_cents), t('wal_processing')), figure(cash(e.paid_out_cents), t('wal_paid_out')))),
    e.payouts.length > 0 && [h('h2', null, t('po_history')), e.payouts.map((p) => h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('b', null, cash(p.amount_cents, p.currency)), payoutBadge(p.status)),
      h('div', { class: 'muted small' }, `${destination(p)} · ${fmtDate(p.created_at)}`),
      p.status === 'rejected' && p.reject_reason && h('div', { class: 'err small' }, p.reject_reason)))],
    h('h2', null, t('wal_income_history')),
    e.items.length ? e.items.map((i) => itemRow(i, i.state === 'earned' ? '+' : '', i.state === 'earned' ? (i.late ? 'wal_late' : 'wal_credited') : 'wal_after')) : empty(t('wal_nothing'), t('wal_nothing_hint')),
  ];
}

function paymentsView(p) {
  const label = { earned: 'wal_charged', upcoming: 'wal_will_charge', refunded: 'wal_not_charged' };
  return [
    h('div', { class: 'card' }, h('div', { class: 'stats two' }, figure(cash(p.paid_cents), t('wal_spent')), figure(cash(p.upcoming_cents), t('wal_upcoming')))),
    p.items.length ? p.items.map((i) => itemRow(i, i.state === 'earned' ? '−' : '', i.late ? 'wal_late' : label[i.state])) : empty(t('wal_no_payments'), t('wal_no_payments_hint')),
  ];
}

const itemRow = (i, sign, note) => h('a', { class: 'card row between money ' + i.state, href: '#/request/' + i.request_id },
  h('div', { class: 'grow' }, h('div', { class: 'title' }, t('sport_' + i.sport)), h('div', { class: 'muted small' }, i.who), h('div', { class: 'muted small' }, fmtDateTime(i.starts_at))),
  h('div', { style: 'text-align:right' }, h('div', { class: 'price' }, sign + cash(i.amount_cents)), h('div', { class: 'muted small' }, t(note))));

function payoutForm(e, w) {
  let method = 'card', all = false;
  const amount = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const last4 = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 4, placeholder: '1234' });
  last4.addEventListener('input', () => (last4.value = last4.value.replace(/\D/g, '').slice(0, 4)));
  amount.addEventListener('input', () => (all = false));
  const methods = h('div');
  const drawMethods = () => methods.replaceChildren(seg([['card', t('po_m_card')], ['bank', t('po_m_bank')]], method, (k) => { method = k; drawMethods(); }));
  drawMethods();
  const everything = h('button', { type: 'button', class: 'chip', onClick: () => { all = true; amount.value = String(Math.floor(toShown(e.available_cents) * 100) / 100); } }, t('po_all'));
  const send = h('button', { class: 'btn dark', onClick: () => run(send, async () => {
    const shown = Number(amount.value.replace(',', '.'));
    if (!(shown > 0)) throw new Error(t('po_need_sum'));
    if (last4.value.length !== 4) throw new Error(t('po_need_digits'));
    // «Всё» отправляет точный остаток: пересчёт через другую валюту не должен оставить копейки
    await post('/wallet/payouts', { amount_cents: all ? e.available_cents : fromShown(shown), method, last4: last4.value });
    openForm = false; toast(t('po_sent')); rerender();
  }) }, t('po_send'));
  return h('div', { class: 'card payform' },
    h('label', { class: 'f' }, `${t('po_sum')}, ${curSymbol()}`), h('div', { class: 'row' }, h('div', { class: 'grow' }, amount), everything),
    h('label', { class: 'f' }, t('po_where')), methods, field(t('po_last4'), last4), h('p', { class: 'muted small' }, t('po_note')), h('div', { class: 'btns' }, send));
}

// Карточка на главной тренера и владельца: сколько можно вывести.
export function walletCard(w) {
  if (!w?.earnings || !state.me) return null;
  return h('a', { class: 'card row between walletlink', href: '#/wallet' },
    h('div', null, h('div', { class: 'muted small' }, t('wal_available')), h('div', { class: 'midsum' }, cash(Math.max(w.earnings.available_cents, 0)))),
    h('span', { class: 'badge lime' }, t('po_btn')));
}
