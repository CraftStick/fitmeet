import { get, post } from '../api.js';
import { t, locale } from '../i18n.js';
import { h, run, toast, field, empty, topbar, chips, money, initials, fmtDate, fmtTime, fmtDateTime, dayKey, parseDt, statusBadge, STATUS_KIND, bellLink, back, icon } from '../ui.js';
import { state, hasRole } from '../state.js';
import { NOTIF } from '../notif_texts.js';
import { flowEl, flowBar } from '../flow.js';

const rerender = () => window.dispatchEvent(new Event('fm:rerender'));
function requestBadge(r) {
  if (r.status === 'venue_agreed' && !r.participations.some(p => p.party === 'venue')) {
    return h('span', { class: 'badge warn' }, t('st_ready'));
  }
  return statusBadge(r.status);
}

const ACTIVE = ['sent', 'counter', 'trainer_agreed', 'venue_agreed'];
let listRole = null, listUser = null;

export const partyOf = (r, role) => (r.athlete_id === state.me.id ? 'athlete' : r.trainer_id === state.me.id ? 'trainer' : role || 'venue');
// Нужен ли ответ от меня сейчас.
export function needsMe(r, party) {
  return (party === 'trainer' && r.status === 'sent') || (party === 'venue' && r.status === 'trainer_agreed') || (party === 'athlete' && (r.status === 'counter' || r.status === 'venue_agreed'));
}
const other = (r, party) => (party === 'athlete' ? [r.trainer_name, r.venue_name].filter(Boolean).join(' · ') : party === 'trainer' ? r.athlete_name : `${r.athlete_name} · ${r.trainer_name}`);

export async function list() {
  const roles = ['athlete', ...(hasRole('trainer') ? ['trainer'] : []), ...(hasRole('venue') ? ['venue'] : [])];
  if (listUser !== state.me.id) { listUser = state.me.id; listRole = null; } // вошли под другим аккаунтом
  if (!listRole) {
    // Первый заход: открываем роль, где что-то ждёт ответа; иначе первую роль с заявками.
    const all = await Promise.all(roles.map(async (r) => [r, await get('/requests', { role: r })]));
    const waiting = all.find(([r, rs]) => rs.some((x) => needsMe(x, r)));
    listRole = (waiting || all.find(([, rs]) => rs.length) || [roles[0]])[0];
  }
  if (!roles.includes(listRole)) listRole = 'athlete';
  // сначала то, что ждёт моего ответа, потом идущие согласования, подтверждённые и в конце история
  const rank = (r) => (needsMe(r, listRole) ? 0 : ACTIVE.includes(r.status) ? 1 : r.status === 'confirmed' ? 2 : 3);
  const rows = (await get('/requests', { role: listRole })).sort((a, b) => rank(a) - rank(b));
  const wait = rows.filter((r) => needsMe(r, listRole)).length;
  return h('div', null, h('div', { class: 'row between' }, h('h1', null, t('requests_title')), bellLink(state.unread)),
    roles.length > 1 && chips(roles.map((r) => [r, t('as_' + r)]), listRole, (r) => { listRole = r; rerender(); }),
    wait > 0 && h('div', { class: 'card', style: 'background:var(--accent);color:var(--on-accent);font-weight:700' }, t('waiting_you').replace('{n}', wait)),
    rows.length ? rows.map((r) => {
      const party = partyOf(r, listRole);
      return h('a', { class: 'card', href: '#/request/' + r.id },
        h('div', { class: 'row between' }, h('div', { class: 'title' }, t('sport_' + r.sport)), requestBadge(r)),
        h('div', { class: 'muted small', style: 'margin:2px 0 6px' }, other(r, party)),
        h('div', { class: 'row between' }, h('span', null, fmtDateTime(r.start_at), r.weeks > 1 && h('span', { class: 'muted' }, ` · ${r.weeks} ${t('weeks_n')}`)), needsMe(r, party) && h('span', { class: 'badge lime' }, t('your_turn'))),
        ACTIVE.includes(r.status) && flowBar(r));
    }) : empty(t('no_requests'), t(listRole === 'athlete' ? 'no_requests_hint' : 'no_requests_hint_' + listRole)));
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
  // «Отменить» не нужна там, где уже есть «Отклонить»: это одно и то же действие
  const ahead = r.instances.some((i) => i.status === 'confirmed' && parseDt(i.starts_at) > new Date());
  if ((ACTIVE.includes(r.status) || (r.status === 'confirmed' && ahead)) && !needsMe(r, party)) {
    actions.append(mk('ghost', t('cancel_request'), async () => { if (confirm(t('cancel_confirm'))) { await post(`/requests/${id}/cancel`); toast(t('cancelled_toast')); rerender(); } }));
  }

  const names = { athlete: r.athlete_name, trainer: r.trainer_name, venue: r.venue_name };
  const talk = r.participations.filter((p) => p.user_id && p.user_id !== state.me.id).map((p) => {
    const b = h('button', { class: 'btn ghost', onClick: () => run(b, async () => { const c = await post('/chats', { user_id: p.user_id }); location.hash = '#/chat/' + c.id; }) }, icon('chat'), `${t('chat_with')}: ${names[p.party] || t('as_' + p.party)}`);
    return b;
  });
  const future = r.instances;
  return h('div', null, topbar(t('sport_' + r.sport), '#/requests', requestBadge(r)),
    flowEl(r, needsMe(r, party)),
    r.participations.filter((p) => p.comment).map((p) => h('div', { class: 'card' }, h('b', null, t('as_' + p.party)), h('div', null, p.comment))),
    r.status === 'counter' && r.proposed_start_at && h('div', { class: 'card notice' }, h('b', null, t('counter_offer')), h('div', null, fmtDateTime(r.proposed_start_at))),
    h('div', { class: 'card' }, h('dl', { class: 'kv', style: 'margin:0' },
      h('dt', null, t('when')), h('dd', null, fmtDateTime(r.start_at)),
      h('dt', null, t('duration')), h('dd', null, `${r.duration_min} ${t('min')}`),
      h('dt', null, t('repeat')), h('dd', null, r.weeks === 1 ? t('once') : `${t('weekly')} · ${r.weeks} ${t('weeks_n')}`),
      h('dt', null, t('as_athlete')), h('dd', null, r.athlete_name),
      h('dt', null, t('as_trainer')), h('dd', null, r.trainer_name),
      r.venue_name && [h('dt', null, t('venue')), h('dd', null, r.venue_name)],
      h('dt', null, t('price')), h('dd', null, [money(r.trainer_price_cents, r.currency), r.venue_price_cents ? ' + ' + money(r.venue_price_cents, r.currency) : ''].join('')))),
    future.length > 1 || (future.length === 1 && r.weeks > 1) ? [h('h2', null, t('dates')), h('div', { class: 'card' }, h('ul', { class: 'tl' }, future.map((i) => instanceRow(i))))] : null,
    actions.children.length ? h('div', { class: 'actionbox' }, actions) : null,
    party === 'athlete' && r.instances.filter((i) => i.status === 'done').slice(-1).map((i) => h('div', { class: 'btns two', style: 'margin:0 0 12px;grid-template-columns:1fr' }, reviewControl(i.id, i.reviewed))),
    h('p', { class: 'muted small' }, t('payment_stub')),
    talk.length ? h('div', { class: 'btns', style: 'margin:0' }, talk) : null);
}

const reviewControl = (instanceId, reviewed) => (reviewed ? h('span', { class: 'badge ok', style: 'align-self:center;justify-self:center' }, t('review_done'))
  : h('button', { class: 'btn sm', onClick: () => (location.hash = '#/review/' + instanceId) }, t('leave_review')));

function instanceRow(i) {
  const cancellable = i.status === 'confirmed' && parseDt(i.starts_at) > new Date();
  const soon = parseDt(i.starts_at) - new Date() < 864e5;
  const btn = cancellable && h('button', { class: 'btn danger sm', onClick: () => run(btn, async () => {
    if (!confirm(soon ? t('late_cancel_confirm') : t('cancel_date_confirm'))) return;
    await post(`/sessions/${i.id}/cancel`); toast(t('cancelled_toast')); rerender();
  }) }, t('cancel_date'));
  return h('li', null, h('span', { class: 'grow' }, fmtDateTime(i.starts_at)), i.late_cancel && h('span', { class: 'badge warn' }, t('late')), i.status !== 'confirmed' && statusBadge(i.status), btn);
}

// Расписание: календарь месяца, точки на днях с занятиями, по нажатию на день — подробности.
export async function schedule(day) {
  const now = new Date();
  const dk = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const asked = day ? new Date(day + 'T00:00') : now; // #/schedule/2026-12-05 с главной
  let view = new Date(asked.getFullYear(), asked.getMonth(), 1);
  let selected = new Date(asked.getFullYear(), asked.getMonth(), asked.getDate());
  const cache = new Map(); // 'год-месяц' -> занятия
  const loadMonth = async (m) => {
    const key = `${m.getFullYear()}-${m.getMonth()}`;
    if (!cache.has(key)) {
      const from = new Date(m.getFullYear(), m.getMonth(), -6), to = new Date(m.getFullYear(), m.getMonth() + 1, 8);
      cache.set(key, await get('/schedule', { from: from.toISOString(), to: to.toISOString() }));
    }
    return cache.get(key);
  };
  const monthName = (d) => new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(d).replace(/\s+г\.$/u, '\u00a0г.');
  const dayName = new Intl.DateTimeFormat(locale(), { weekday: 'short' });
  const dayLabel = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long' });
  const weekdays = Array.from({ length: 7 }, (_, i) => dayName.format(new Date(2024, 0, 1 + i)));

  const grid = h('div', { class: 'calgrid' });
  const title = h('div', { class: 'caltitle' });
  const detail = h('div', { class: 'caldetail' });
  const shift = (n) => { view = new Date(view.getFullYear(), view.getMonth() + n, 1); draw(); };
  const head = h('div', { class: 'calhead' },
    h('button', { type: 'button', class: 'calnav', 'aria-label': t('cal_prev'), onClick: () => shift(-1) }, icon('arrowleft')),
    title,
    h('button', { type: 'button', class: 'calnav next', 'aria-label': t('cal_next'), onClick: () => shift(1) }, icon('arrowleft')),
    h('button', { type: 'button', class: 'caltoday', onClick: () => { view = new Date(now.getFullYear(), now.getMonth(), 1); selected = new Date(now.getFullYear(), now.getMonth(), now.getDate()); draw(); } }, t('cal_today')));

  async function draw() {
    title.textContent = monthName(view);
    const items = await loadMonth(view);
    const byDay = new Map();
    for (const it of items) { const k = dk(parseDt(it.starts_at)); (byDay.get(k) || byDay.set(k, []).get(k)).push(it); }
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // неделя с понедельника
    const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const cells = weekdays.map((w) => h('div', { class: 'calwd' }, w));
    for (let i = 0; i < offset; i++) cells.push(h('div', { class: 'calcell empty' }));
    for (let d = 1; d <= days; d++) {
      const date = new Date(view.getFullYear(), view.getMonth(), d), list = byDay.get(dk(date)) || [];
      const kinds = [...new Set(list.map((x) => STATUS_KIND[x.status] || ''))].slice(0, 3);
      cells.push(h('button', { type: 'button', class: 'calcell' + (dk(date) === dk(now) ? ' today' : '') + (dk(date) === dk(selected) ? ' sel' : '') + (list.length ? ' has' : ''),
        'aria-label': dayLabel.format(date) + (list.length ? `, ${list.length}` : ''),
        onClick: () => { selected = date; draw(); } },
      h('span', null, String(d)), list.length ? h('span', { class: 'dots' }, kinds.map((k) => h('i', { class: 'dot ' + k }))) : null));
    }
    grid.replaceChildren(...cells);
    drawDetail(byDay.get(dk(selected)) || []);
  }

  function drawDetail(list) {
    const label = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(selected);
    detail.replaceChildren(h('h2', { class: 'daylabel' }, label),
      ...(list.length ? list.map(sessionCard) : [h('div', { class: 'card muted center' }, t('cal_no_day'))]));
  }

  function sessionCard(s) {
    const start = parseDt(s.starts_at), end = new Date(start.getTime() + s.duration_min * 60000);
    const hm = (d) => new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(d);
    const rowsKv = [
      [t('sc_time'), `${hm(start)}–${hm(end)} · ${s.duration_min} ${t('min')}`],
      s.my_party !== 'athlete' && s.athlete_name ? [t('sc_athlete'), s.athlete_name] : null,
      s.my_party !== 'trainer' && s.trainer_name ? [t('sc_trainer'), s.trainer_name] : null,
      s.venue_name ? [t('sc_venue'), s.venue_name] : null,
    ].filter(Boolean);
    return h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('div', { class: 'title' }, t('sport_' + s.sport)), statusBadge(s.status)),
      h('dl', { class: 'kv', style: 'margin:10px 0 0' }, rowsKv.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
      h('div', { class: 'btns two' }, h('button', { class: 'btn ghost sm', onClick: () => (location.hash = '#/request/' + s.request_id) }, t('details')),
        s.status === 'done' && s.my_party === 'athlete' ? reviewControl(s.instance_id, s.reviewed) : null));
  }

  const root = h('div', null, h('h1', null, t('schedule_title')), h('div', { class: 'card cal' }, head, grid), detail);
  await draw();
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
  payout_paid: ['ok', 'wallet'],
  payout_rejected: ['bad', 'wallet'],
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
  const actionTypes = new Set(['request_new', 'request_for_venue', 'need_final_confirm', 'counter_offer']);
  const ids = [...new Set(rows.filter((n) => !n.read_at && actionTypes.has(n.type)).map((n) => n.payload?.request_id).filter(Boolean))].slice(0, 10);
  const actionable = new Map(await Promise.all(ids.map(async (id) => [id, await get(`/requests/${id}`).catch(() => null)])));
  const markAll = h('button', { class: 'btn ghost sm', onClick: () => run(markAll, async () => { await post('/notifications/read', {}); rerender(); }) }, t('mark_read'));
  const text = (n) => {
    const [title, body] = (NOTIF[n.type] && (NOTIF[n.type][locale()] || NOTIF[n.type].ru)) || [t('notif_generic'), ''];
    if (n.type === 'chat_message' && n.payload && n.payload.sender_name) return [n.payload.sender_name, t('chat_new_from')];
    return [title, body];
  };
  const open = (n, unread) => {
    if (unread.length) post('/notifications/read', { ids: unread }).catch(() => {});
    const p = n.payload || {};
    if (p.request_id) location.hash = '#/request/' + p.request_id;
    else if (p.chat_id) location.hash = '#/chat/' + p.chat_id;
    else if (n.type === 'session_done') location.hash = '#/schedule';
    else if (p.payout_id) location.hash = '#/wallet';
    else if (n.type.startsWith('moderation_')) {
      if (p.kind === 'trainers') location.hash = '#/trainer-profile';
      else if (p.kind === 'venues') location.hash = '#/my-venues';
      else rerender();
    } else if (p.venue_id) location.hash = '#/venue/' + p.venue_id;
    else rerender();
  };
  const list = h('div');
  let lastDay = '';
  const groups = new Map();
  for (const n of rows) {
    const id = n.payload?.request_id;
    const key = id ? `${dayKey(n.created_at)}:${n.type}:${id}` : n.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  const renderedActions = new Set();
  for (const group of groups.values()) {
    const [n] = group;
    const unread = group.filter((item) => !item.read_at).map((item) => item.id);
    const k = dayKey(n.created_at);
    if (k !== lastDay) { list.append(h('div', { class: 'day' }, dayLabel(n.created_at))); lastDay = k; }
    const [kind, ico] = NOTIF_STYLE[n.type] || ['info', 'bell'];
    const [title, body] = text(n);
    const id = n.payload?.request_id;
    const request = actionable.get(id);
    let action;
    if (unread.length && actionTypes.has(n.type) && request && !renderedActions.has(id) && needsMe(request, partyOf(request))) {
      renderedActions.add(id);
      const key = { counter: 'accept_counter', venue_agreed: 'confirm_final', trainer_agreed: 'venue_agree' }[request.status] || 'agree';
      action = h('button', { class: 'btn sm', onClick: () => run(action, async () => {
        const start = request.status === 'counter' ? request.proposed_start_at : request.start_at;
        if (!confirm(`${t(key)}: ${t('sport_' + request.sport)} · ${fmtDateTime(start)}?`)) return;
        await post(`/requests/${id}/decision`, { decision: 'agree' });
        await post('/notifications/read', { ids: unread }).catch(() => {});
        toast(t('done_toast')); rerender();
      }) }, t(key));
    }
    list.append(h('div', { class: 'ntf-group' }, h('button', { class: 'ntf' + (unread.length ? ' unread' : ''), onClick: () => open(n, unread) },
      h('span', { class: 'ntf-ico ' + kind }, icon(ico), unread.length && h('i', { class: 'ntf-dot' })),
      h('span', { class: 'ntf-main' },
        h('span', { class: 'ntf-top' }, h('b', null, title + (group.length > 1 ? ` ×${group.length}` : '')), h('time', null, fmtTime(n.created_at))),
        body && h('span', { class: 'ntf-body' }, body),
        n.payload && n.payload.reason && h('span', { class: 'ntf-reason' }, t('reason') + ': ' + n.payload.reason))), action && h('div', { class: 'ntf-act' }, action)));
  }
  return h('div', null,
    topbar(t('notifications_title'), '#/home'),
    rows.some((n) => !n.read_at) && h('div', { class: 'row', style: 'justify-content:flex-end;margin:4px 0 -4px' }, markAll),
    rows.length ? list : h('div', { class: 'empty' }, h('div', { class: 'ntf-ico info big' }, icon('bell')), h('b', null, t('no_notifications')), t('no_notifications_hint')));
}
