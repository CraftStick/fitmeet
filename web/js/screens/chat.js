import { get, post, del } from '../api.js';
import { t } from '../i18n.js';
import { h, run, toast, empty, back, initials, parseDt, fmtDate, fmtTime, dayKey, icon, bellLink, sheet, avatarEl } from '../ui.js';
import { state } from '../state.js';

const POLL_MS = 2500;
const short = (s) => {
  const d = parseDt(s), now = new Date();
  return d.toDateString() === now.toDateString() ? fmtTime(s) : fmtDate(s);
};

// Статус собеседника, как в мессенджерах: печатает / в сети / был(а) в сети ...
function statusOf(info) {
  if (info.other_typing) return { text: t('st_typing'), cls: 'typing' };
  if (info.other_online) return { text: t('st_online'), cls: 'online' };
  if (!info.other_last_seen_at) return { text: t('st_offline'), cls: '' };
  const d = parseDt(info.other_last_seen_at), now = new Date(), yest = new Date(now.getTime() - 86400000);
  const when = d.toDateString() === now.toDateString() ? `${t('st_today')} ${t('st_at')} ${fmtTime(info.other_last_seen_at)}`
    : d.toDateString() === yest.toDateString() ? `${t('st_yesterday')} ${t('st_at')} ${fmtTime(info.other_last_seen_at)}` : fmtDate(info.other_last_seen_at);
  return { text: `${t('st_seen')} ${when}`, cls: '' };
}

export async function list() {
  const content = h('div');
  const root = h('div', null, h('div', { class: 'row between' }, h('h1', null, t('chats_title')), bellLink(state.unread)), content);
  const fill = (rows) => content.replaceChildren(...(rows.length ? rows.map(row) : [empty(t('no_chats'), t('no_chats_hint'))]));
  const reload = async () => fill(await get('/chats'));

  function menu(c) {
    sheet(c.other_name, [
      { label: t(c.pinned ? 'chat_unpin' : 'chat_pin'), run: async () => { try { await post(`/chats/${c.id}/pin`, { pinned: !c.pinned }); await reload(); } catch (e) { toast(e.message, true); } } },
      { label: t('chat_delete'), danger: true, run: () => sheet(t('del_chat_title').replace('{name}', c.other_name), [
        { label: t('del_for_me'), danger: true, run: async () => { try { await del(`/chats/${c.id}`); await reload(); } catch (e) { toast(e.message, true); } } },
        { label: t('del_chat_both').replace('{name}', c.other_name), danger: true, run: async () => { try { await del(`/chats/${c.id}`, { for_all: true }); await reload(); } catch (e) { toast(e.message, true); } } },
      ]) },
    ]);
  }
  const row = (c) => h('a', { class: 'card', href: '#/chat/' + c.id },
    h('div', { class: 'row' }, avatarEl(c.other_name, c.other_id, c.other_avatar_v),
      h('div', { class: 'grow' }, h('div', { class: 'row between' }, h('div', { class: 'title row', style: 'gap:6px' }, c.other_name, c.pinned && h('span', { class: 'pinned', 'aria-label': t('chat_pin') }, icon('pushpin'))), h('span', { class: 'muted small' }, short(c.last_at))),
        h('div', { class: 'row between' }, c.last_deleted ? h('div', { class: 'muted small clip', style: 'font-style:italic' }, t('msg_deleted')) : h('div', { class: 'muted small clip' }, c.last_text), c.unread > 0 && h('span', { class: 'cnt' }, c.unread))),
      h('button', { type: 'button', class: 'rowmenu', 'aria-label': t('chat_actions'), onClick: (e) => { e.preventDefault(); e.stopPropagation(); menu(c); } }, icon('dots'))));
  fill(await get('/chats'));
  return root;
}

export async function chat(id) {
  const [info, first] = await Promise.all([get('/chats/' + id), get(`/chats/${id}/messages`)]);
  const els = new Map(); // id сообщения -> элемент пузыря
  let lastId = 0, lastDay = '';
  const box = h('div', { class: 'msgs' });

  function bubbleOf(m) {
    const mine = m.sender_id === state.me.id;
    const menuBtn = h('button', { type: 'button', class: 'bmenu', 'aria-label': t('msg_actions'), onClick: (e) => { e.stopPropagation(); msgMenu(m, mine); } }, icon('dots'));
    return h('div', { class: 'bubble ' + (mine ? 'me' : 'them') + (m.deleted_all ? ' gone' : '') },
      h('span', null, m.deleted_all ? t('msg_deleted') : m.text), h('div', { class: 'bmeta' }, h('i', null, fmtTime(m.created_at)), menuBtn));
  }
  function msgMenu(m, mine) {
    const acts = [{ label: t('del_for_me'), danger: true, run: () => removeMsg(m, false) }];
    if (mine && !m.deleted_all) acts.push({ label: t('del_for_all'), danger: true, run: () => removeMsg(m, true) });
    sheet(null, acts);
  }
  async function removeMsg(m, forAll) {
    try { await del(`/chats/${id}/messages/${m.id}`, forAll ? { for_all: true } : undefined); await refresh(); } catch (e) { toast(e.message, true); }
  }
  function add(m) {
    if (els.has(m.id)) return;
    lastId = Math.max(lastId, m.id);
    const k = dayKey(m.created_at);
    if (k !== lastDay) { box.append(h('div', { class: 'daysep' }, fmtDate(m.created_at))); lastDay = k; }
    const el = bubbleOf(m);
    els.set(m.id, el);
    box.append(el);
  }
  // Сверяем экран с сервером: новые сообщения, удалённые у всех (меняются на пометку) и удалённые у меня (пропадают).
  function reconcile(rows) {
    const ids = new Set(rows.map((m) => m.id));
    for (const [mid, el] of els) if (!ids.has(mid)) { el.remove(); els.delete(mid); }
    rows.forEach((m) => {
      if (!els.has(m.id)) { add(m); return; }
      const el = els.get(m.id);
      if (m.deleted_all && !el.classList.contains('gone')) { const nu = bubbleOf(m); el.replaceWith(nu); els.set(m.id, nu); }
    });
    box.querySelectorAll('.daysep').forEach((d) => { if (!d.nextElementSibling || d.nextElementSibling.classList.contains('daysep')) d.remove(); });
    if (!els.size && !box.querySelector('.empty')) box.append(h('div', { class: 'empty small' }, t('chat_empty')));
  }
  async function refresh() { reconcile(await get(`/chats/${id}/messages`)); }
  const nearBottom = () => window.innerHeight + window.scrollY >= document.body.scrollHeight - 160;
  const toBottom = () => window.scrollTo({ top: document.body.scrollHeight });

  first.forEach(add);
  if (!first.length) box.append(h('div', { class: 'empty small' }, t('chat_empty')));

  const input = h('textarea', { rows: 1, maxlength: 1000, placeholder: t('chat_ph'), 'aria-label': t('chat_ph') });
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; };
  input.addEventListener('input', grow);
  const sendBtn = h('button', { class: 'sendbtn', 'aria-label': t('send') }, icon('send'));
  async function send() {
    const text = input.value.trim();
    if (!text) return;
    sendBtn.disabled = true;
    try {
      const m = await post(`/chats/${id}/messages`, { text });
      box.querySelector('.empty')?.remove();
      input.value = ''; grow(); add(m); toBottom();
    } catch (e) { toast(e.message, true); } finally { sendBtn.disabled = false; input.focus(); }
  }
  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });

  const statusEl = h('div', { class: 'chatstatus' });
  const paint = (i) => { const s = statusOf(i); statusEl.textContent = s.text; statusEl.className = 'chatstatus ' + s.cls; };
  paint(info);
  const head = h('div', { class: 'chathead' }, back('#/chats'), avatarEl(info.other_name, info.other_id, info.other_avatar_v, 'sm'),
    h('div', { class: 'grow' }, h('div', { class: 'title' }, info.other_name), statusEl));
  let typedAt = 0;
  input.addEventListener('input', () => { const now = Date.now(); if (input.value && now - typedAt > 3000) { typedAt = now; post(`/chats/${id}/typing`).catch(() => {}); } });

  const root = h('div', { class: 'chatpage' },
    head, box,
    h('div', { class: 'composer' }, input, sendBtn));

  post(`/chats/${id}/read`).catch(() => {});
  setTimeout(toBottom, 30);

  // Простой опрос: новые сообщения подтягиваются раз в несколько секунд, пока чат открыт.
  const timer = setInterval(async () => {
    if (!root.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return;
    try {
      get('/chats/' + id).then(paint).catch(() => {});
      const rows = await get(`/chats/${id}/messages`);
      const stick = nearBottom(), before = lastId;
      reconcile(rows);
      if (rows.some((m) => m.id > before && m.sender_id !== state.me.id)) post(`/chats/${id}/read`).catch(() => {});
      if (stick && lastId > before) toBottom();
    } catch { /* сеть моргнула, попробуем на следующем тике */ }
  }, POLL_MS);
  return root;
}
