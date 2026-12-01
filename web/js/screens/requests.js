import { get, post } from '../api.js';
import { t, locale } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, money, initials, fmtDate, fmtTime, fmtDateTime, dayKey, parseDt, statusBadge, bellLink, back, icon } from '../ui.js';
import { state, hasRole } from '../state.js';
import { NOTIF } from '../notif_texts.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
const ACTIVE = ['sent', 'counter', 'trainer_agreed', 'venue_agreed'];
let listRole = null;

export const partyOf = (r, role) => (r.athlete_id === state.me.id ? 'athlete' : r.trainer_id === state.me.id ? 'trainer' : role || 'venue');
// Нужен ли ответ от меня сейчас.
export function needsMe(r, party) {
  return (party === 'trainer' && r.status === 'sent') || (party === 'venue' && r.status === 'trainer_agreed') || (party === 'athlete' && (r.status === 'counter' || r.status === 'venue_agreed'));
}
const other = (r, party) => (party === 'athlete' ? [r.trainer_name, r.venue_name].filter(Boolean).join(' · ') : party === 'trainer' ? r.athlete_name : `${r.athlete_name} · ${r.trainer_name}`);

export async function list() {
  const roles = ['athlete', ...(hasRole('trainer') ? ['trainer'] : []), ...(hasRole('venue') ? ['venue'] : [])];
  if (!listRole) {
    // Первый заход: открываем роль, где что-то ждёт ответа; иначе первую роль с заявками.
    const all = await Promise.all(roles.map(async (r) => [r, await get('/requests', { role: r })]));
    const waiting = all.find(([r, rs]) => rs.some((x) => needsMe(x, r)));
    listRole = (waiting || all.find(([, rs]) => rs.length) || [roles[0]])[0];
  }
  if (!roles.includes(listRole)) listRole = 'athlete';
  const rows = await get('/requests', { role: listRole });
  const wait = rows.filter((r) => needsMe(r, listRole)).length;
  return h('div', null, h('div', { class: 'row between' }, h('h1', null, t('requests_title')), bellLink(state.unread)),
    roles.length > 1 && chips(roles.map((r) => [r, t('as_' + r)]), listRole, (r) => { listRole = r; rerender(); }),
    wait > 0 && h('div', { class: 'card', style: 'background:var(--lime);color:var(--forest);font-weight:700' }, t('waiting_you').replace('{n}', wait)),
    rows.length ? rows.map((r) => {
      const party = partyOf(r, listRole);
      return h('a', { class: 'card', href: '#/request/' + r.id },
        h('div', { class: 'row between' }, h('div', { class: 'title' }, t('sport_' + r.sport)), statusBadge(r.status)),
        h('div', { class: 'muted small', style: 'margin:2px 0 6px' }, other(r, party)),
        h('div', { class: 'row between' }, h('span', null, fmtDateTime(r.start_at), r.weeks > 1 && h('span', { class: 'muted' }, ` · ${r.weeks} ${t('weeks_n')}`)), needsMe(r, party) && h('span', { class: 'badge lime' }, t('your_turn'))));
    }) : empty(t('no_requests'), t('no_requests_hint')));
}

export async function detail(id) {
  const r = await get('/requests/' + id);
  const party = partyOf(r);
  const act = (decision, extra = {}) => post(`/requests/${id}/decision`, { decision, ...extra }).then(() => { toast(t('done_toast')); rerender(); });
  const actions = h('div', { class: 'btns' });
  const mk = (cls, label, fn) => { const b = h('button', { class: 'btn ' + cls, onClick: () => run(b, fn) }, label); return b; };

  if (party === 'trainer' && r.status === 'sent') {
    const when = h('input', { type: 'datetime-local' });
    const comment = h('input', { placeholder: t('comment_ph'), maxlength: 300 });
    actions.append(mk('', t('agree'), () => act('agree')),
      h('div', { class: 'card', style: 'margin:0' }, h('b', null, t('counter_title')), field(t('new_time'), when), field(t('comment'), comment),
        mk('ghost', t('send_counter'), () => { if (!when.value) throw new Error(t('pick_time')); return act('counter', { proposed_start_at: new Date(when.value).toISOString(), comment: comment.value }); })),
      mk('danger', t('decline'), () => act('decline')));
  } else if (party === 'venue' && r.status === 'trainer_agreed') {
    actions.append(mk('', t('venue_agree'), () => act('agree')), mk('danger', t('decline'), () => act('decline')));
  } else if (party === 'athlete' && (r.status === 'counter' || r.status === 'venue_agreed')) {
    actions.append(mk('', r.status === 'counter' ? t('accept_counter') : t('confirm_final'), () => act('agree')), mk('danger', t('decline'), () => act('decline')));
  }
  if (ACTIVE.includes(r.status) || r.status === 'confirmed') {
    actions.append(mk('ghost', t('cancel_request'), async () => { if (confirm(t('cancel_confirm'))) { await post(`/requests/${id}/cancel`); toast(t('cancelled_toast')); rerender(); } }));
  }

  const names = { athlete: r.athlete_name, trainer: r.trainer_name, venue: r.venue_name };
  const talk = r.participations.filter((p) => p.user_id && p.user_id !== state.me.id).map((p) => {
    const b = h('button', { class: 'btn ghost', onClick: () => run(b, async () => { const c = await post('/chats', { user_id: p.user_id }); location.hash = '#/chat/' + c.id; }) }, icon('chat'), `${t('chat_with')}: ${names[p.party] || t('as_' + p.party)}`);
    return b;
  });
  const label = (p) => t('as_' + p);
  const partsFor = r.participations.map((p) => h('li', null, h('span', { class: 'dot ' + p.decision }), h('span', { class: 'grow' }, label(p.party)), h('span', { class: 'muted small' }, t('d_' + p.decision))));
  const future = r.instances;
  return h('div', null, topbar(t('sport_' + r.sport), '#/requests', statusBadge(r.status)),
    r.status === 'counter' && r.proposed_start_at && h('div', { class: 'card', style: 'background:#FFE9C7' }, h('b', null, t('counter_offer')), h('div', null, fmtDateTime(r.proposed_start_at))),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' },
      h('dt', null, t('when')), h('dd', null, fmtDateTime(r.start_at)),
      h('dt', null, t('duration')), h('dd', null, `${r.duration_min} ${t('min')}`),
      h('dt', null, t('repeat')), h('dd', null, r.weeks === 1 ? t('once') : `${t('weekly')} · ${r.weeks} ${t('weeks_n')}`),
      h('dt', null, t('as_athlete')), h('dd', null, r.athlete_name),
      h('dt', null, t('as_trainer')), h('dd', null, r.trainer_name),
      r.venue_name && [h('dt', null, t('venue')), h('dd', null, r.venue_name)],
      h('dt', null, t('price')), h('dd', null, [money(r.trainer_price_cents, r.currency), r.venue_price_cents ? ' + ' + money(r.venue_price_cents, r.currency) : ''].join('')))),
    h('h2', null, t('approvals')), h('div', { class: 'card' }, h('ul', { class: 'tl' }, partsFor)),
    future.length > 1 || (future.length === 1 && r.weeks > 1) ? [h('h2', null, t('dates')), h('div', { class: 'card' }, h('ul', { class: 'tl' }, future.map((i) => instanceRow(i))))] : null,
    h('p', { class: 'muted small' }, t('payment_stub')), h('div', { class: 'btns', style: 'margin:0 0 10px' }, talk), actions);
}

function instanceRow(i) {
  const cancellable = i.status === 'confirmed' && parseDt(i.starts_at) > new Date();
  const soon = parseDt(i.starts_at) - new Date() < 864e5;
  const btn = cancellable && h('button', { class: 'btn danger sm', onClick: () => run(btn, async () => {
    if (!confirm(soon ? t('late_cancel_confirm') : t('cancel_date_confirm'))) return;
    await post(`/sessions/${i.id}/cancel`); toast(t('cancelled_toast')); rerender();
  }) }, t('cancel_date'));
  return h('li', null, h('span', { class: 'grow' }, fmtDateTime(i.starts_at)), i.late_cancel && h('span', { class: 'badge warn' }, t('late')), i.status !== 'confirmed' && statusBadge(i.status), btn);
}

export async function schedule() {
  const rows = (await get('/schedule')).filter((s) => s.status !== 'cancelled' || parseDt(s.starts_at) > Date.now() - 7 * 864e5);
  const upcoming = rows.filter((s) => parseDt(s.starts_at) >= Date.now() - 36e5 || s.status === 'confirmed');
  const root = h('div', null, h('h1', null, t('schedule_title')));
  if (!rows.length) { root.append(empty(t('no_sessions'), t('no_sessions_hint'))); return root; }
  let last = '';
  for (const s of rows) {
    const k = dayKey(s.starts_at);
    if (k !== last) { root.append(h('div', { class: 'day' }, fmtDate(s.starts_at))); last = k; }
    const who = s.my_party === 'athlete' ? [s.trainer_name, s.venue_name].filter(Boolean).join(' · ') : s.my_party === 'trainer' ? s.athlete_name : `${s.athlete_name} · ${s.trainer_name}`;
    root.append(h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('div', { class: 'title' }, fmtTime(s.starts_at) + ' · ' + t('sport_' + s.sport)), statusBadge(s.status)),
      h('div', { class: 'muted small' }, `${who} · ${s.duration_min} ${t('min')}`),
      h('div', { class: 'btns two' }, h('button', { class: 'btn ghost sm', onClick: () => (location.hash = '#/request/' + s.request_id) }, t('details')),
        s.status === 'done' && s.my_party === 'athlete' ? h('button', { class: 'btn sm', onClick: () => (location.hash = '#/review/' + s.instance_id) }, t('leave_review')) : null)));
  }
  return root;
}

// Как выглядит каждый тип уведомления: [окраска, иконка].
const NOTIF_STYLE = {
  request_new: ['info', 'doc'],
  request_for_venue: ['info', 'doc'],
  trainer_agreed: ['ok', 'check'],
  venue_agreed: ['ok', 'check'],
  need_final_confirm: ['warn', 'clock'],
  counter_offer: ['warn', 'swap'],
  request_declined: ['bad', 'x'],
  request_cancelled: ['bad', 'x'],
  request_expired: ['bad', 'clock'],
  session_confirmed: ['ok', 'check'],
  session_cancelled: ['bad', 'x'],
  session_done: ['ok', 'star'],
  moderation_published: ['ok', 'check'],
  moderation_rejected: ['bad', 'x'],
  verified_personally: ['ok', 'shield'],
  verification_rejected: ['bad', 'shield'],
  claim_approved: ['ok', 'key'],
  claim_rejected: ['bad', 'key'],
  chat_message: ['info', 'chat'],
};

function dayLabel(iso) {
  const d = parseDt(iso), today = new Date(), yest = new Date(Date.now() - 864e5);
  if (d.toDateString() === today.toDateString()) return t('today');
  if (d.toDateString() === yest.toDateString()) return t('yesterday');
  return fmtDate(iso);
}

export async function notifications() {
  const rows = await get('/notifications');
  const markAll = h('button', { class: 'btn ghost sm', onClick: () => run(markAll, async () => { await post('/notifications/read', {}); rerender(); }) }, t('mark_read'));
  const text = (n) => {
    const [title, body] = (NOTIF[n.type] && (NOTIF[n.type][locale()] || NOTIF[n.type].ru)) || [t('notif_generic'), ''];
    if (n.type === 'chat_message' && n.payload && n.payload.sender_name) return [n.payload.sender_name, t('chat_new_from')];
    return [title, body];
  };
  const open = (n) => {
    if (!n.read_at) post('/notifications/read', { ids: [n.id] }).catch(() => {});
    const p = n.payload || {};
    if (p.request_id) location.hash = '#/request/' + p.request_id;
    else if (p.chat_id) location.hash = '#/chat/' + p.chat_id;
    else if (n.type === 'session_done') location.hash = '#/schedule';
    else if (p.venue_id) location.hash = '#/venue/' + p.venue_id;
    else rerender();
  };
  const list = h('div');
  let lastDay = '';
  for (const n of rows) {
    const k = dayKey(n.created_at);
    if (k !== lastDay) { list.append(h('div', { class: 'day' }, dayLabel(n.created_at))); lastDay = k; }
    const [kind, ico] = NOTIF_STYLE[n.type] || ['info', 'bell'];
    const [title, body] = text(n);
    list.append(h('button', { class: 'ntf' + (n.read_at ? '' : ' unread'), onClick: () => open(n) },
      h('span', { class: 'ntf-ico ' + kind }, icon(ico), !n.read_at && h('i', { class: 'ntf-dot' })),
      h('span', { class: 'ntf-main' },
        h('span', { class: 'ntf-top' }, h('b', null, title), h('time', null, fmtTime(n.created_at))),
        body && h('span', { class: 'ntf-body' }, body),
        n.payload && n.payload.reason && h('span', { class: 'ntf-reason' }, t('reason') + ': ' + n.payload.reason))));
  }
  return h('div', null,
    topbar(t('notifications_title'), '#/requests'),
    rows.some((n) => !n.read_at) && h('div', { class: 'row', style: 'justify-content:flex-end;margin:4px 0 -4px' }, markAll),
    rows.length ? list : h('div', { class: 'empty' }, h('div', { class: 'ntf-ico info big' }, icon('bell')), h('b', null, t('no_notifications')), t('no_notifications_hint')));
}
