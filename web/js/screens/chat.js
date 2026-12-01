import { get, post } from '../api.js';
import { t } from '../i18n.js';
import { h, run, toast, empty, topbar, initials, parseDt, fmtDate, fmtTime, dayKey, icon, bellLink } from '../ui.js';
import { state } from '../state.js';

const POLL_MS = 4000;
const short = (s) => {
  const d = parseDt(s), now = new Date();
  return d.toDateString() === now.toDateString() ? fmtTime(s) : fmtDate(s);
};

export async function list() {
  const rows = await get('/chats');
  return h('div', null,
    h('div', { class: 'row between' }, h('h1', null, t('chats_title')), bellLink(state.unread)),
    rows.length ? rows.map((c) => h('a', { class: 'card', href: '#/chat/' + c.id },
      h('div', { class: 'row' }, h('div', { class: 'avatar' }, initials(c.other_name)),
        h('div', { class: 'grow' }, h('div', { class: 'row between' }, h('div', { class: 'title' }, c.other_name), h('span', { class: 'muted small' }, short(c.last_at))),
          h('div', { class: 'row between' }, h('div', { class: 'muted small clip' }, c.last_text), c.unread > 0 && h('span', { class: 'cnt' }, c.unread)))))) : empty(t('no_chats'), t('no_chats_hint')));
}

export async function chat(id) {
  const [info, first] = await Promise.all([get('/chats/' + id), get(`/chats/${id}/messages`)]);
  const seen = new Set();
  let lastId = 0, lastDay = '';
  const box = h('div', { class: 'msgs' });

  function add(m) {
    if (seen.has(m.id)) return;
    seen.add(m.id); lastId = Math.max(lastId, m.id);
    const k = dayKey(m.created_at);
    if (k !== lastDay) { box.append(h('div', { class: 'daysep' }, fmtDate(m.created_at))); lastDay = k; }
    const mine = m.sender_id === state.me.id;
    box.append(h('div', { class: 'bubble ' + (mine ? 'me' : 'them') }, h('span', null, m.text), h('i', null, fmtTime(m.created_at))));
  }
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

  const root = h('div', { class: 'chatpage' },
    topbar(info.other_name, '#/chats'), box,
    h('div', { class: 'composer' }, input, sendBtn));

  post(`/chats/${id}/read`).catch(() => {});
  setTimeout(toBottom, 30);

  // Простой опрос: новые сообщения подтягиваются раз в несколько секунд, пока чат открыт.
  const timer = setInterval(async () => {
    if (!root.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return;
    try {
      const fresh = await get(`/chats/${id}/messages`, { after: lastId });
      if (!fresh.length) return;
      const stick = nearBottom();
      fresh.forEach(add);
      if (fresh.some((m) => m.sender_id !== state.me.id)) post(`/chats/${id}/read`).catch(() => {});
      if (stick) toBottom();
    } catch { /* сеть моргнула, попробуем на следующем тике */ }
  }, POLL_MS);
  return root;
}
