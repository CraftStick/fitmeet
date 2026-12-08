// Обложки площадок: нарисованные сцены по виду спорта. Это не фотографии конкретного места.
import { h } from './ui.js';

const svg = (body, bg) => `<svg viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="160" fill="${bg}"/>${body}</svg>`;
const line = 'fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"';

const SCENES = {
  // корт сверху, под сеткой по центру
  court: svg(`<rect x="62" y="24" width="196" height="112" fill="#5F82D9"/><g ${line}><rect x="62" y="24" width="196" height="112"/><path d="M62 42H258M62 118H258M108 42V118M212 42V118M108 80H212"/></g><path d="M160 14V146" stroke="#17151F" stroke-width="5"/><circle cx="190" cy="61" r="9" fill="#FFC061"/>`, '#A9CCFF'),
  // футбольное поле: центр и штрафные
  pitch: svg(`<rect x="52" y="22" width="216" height="116" fill="#4FA572"/><g ${line}><rect x="52" y="22" width="216" height="116"/><path d="M160 22V138M52 50H90V110H52M268 50H230V110H268"/><circle cx="160" cy="80" r="26"/></g><circle cx="160" cy="80" r="7" fill="#fff"/>`, '#9FDDB5'),
  // зал: окна, стойка и штанга
  gym: svg(`<g fill="#33304A"><rect x="22" y="18" width="78" height="62" rx="8"/><rect x="121" y="18" width="78" height="62" rx="8"/><rect x="220" y="18" width="78" height="62" rx="8"/></g><rect y="118" width="320" height="42" fill="#0C0B12"/><rect x="62" y="99" width="196" height="8" rx="4" fill="#E9E7F0"/><g fill="#B7A4FB"><rect x="78" y="72" width="18" height="62" rx="7"/><rect x="100" y="83" width="12" height="40" rx="5"/><rect x="224" y="72" width="18" height="62" rx="7"/><rect x="208" y="83" width="12" height="40" rx="5"/></g>`, '#17151F'),
  // парк: солнце, холмы, дорожка, деревья
  park: svg(`<circle cx="262" cy="38" r="20" fill="#FFC061"/><path d="M0 98Q80 58 170 96T320 84V160H0Z" fill="#9FDDB5"/><path d="M0 122Q100 96 200 122T320 116V160H0Z" fill="#63BE8C"/><path d="M130 160Q170 134 150 116" fill="none" stroke="#EFE6CF" stroke-width="14" stroke-linecap="round"/><g fill="#3E9C6E"><circle cx="58" cy="72" r="26"/><circle cx="86" cy="90" r="18"/><circle cx="232" cy="92" r="22"/></g><g stroke="#5B4327" stroke-width="6"><path d="M58 92V124M86 104V126M232 108V132"/></g>`, '#E7E1FF'),
};

// Квадратные миниатюры для списков: широкая сцена в квадрате обрезается и не читается.
const mini = (body, bg) => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${body}</svg>`;
const MINI = {
  court: mini('<rect x="16" y="10" width="32" height="44" fill="#5F82D9" stroke="#fff" stroke-width="2"/><path d="M22 10V54M42 10V54M22 21H42M22 43H42M32 21V43" stroke="#fff" stroke-width="1.5" fill="none"/><path d="M12 32H52" stroke="#17151F" stroke-width="2.5"/>', '#A9CCFF'),
  pitch: mini('<rect x="10" y="15" width="44" height="34" fill="#4FA572" stroke="#fff" stroke-width="2"/><path d="M32 15V49M10 24H18V40H10M54 24H46V40H54" stroke="#fff" stroke-width="1.5" fill="none"/><circle cx="32" cy="32" r="7" stroke="#fff" stroke-width="1.5" fill="none"/>', '#9FDDB5'),
  gym: mini('<rect x="18" y="29.5" width="28" height="5" rx="2.5" fill="#fff"/><g fill="#B7A4FB"><rect x="17" y="18" width="7" height="28" rx="3"/><rect x="10" y="23" width="5" height="18" rx="2.5"/><rect x="40" y="18" width="7" height="28" rx="3"/><rect x="49" y="23" width="5" height="18" rx="2.5"/></g>', '#17151F'),
  park: mini('<circle cx="49" cy="15" r="7" fill="#FFC061"/><path d="M0 46Q20 34 40 45T64 42V64H0Z" fill="#63BE8C"/><path d="M26 34V52" stroke="#5B4327" stroke-width="3.5"/><circle cx="26" cy="28" r="13" fill="#3E9C6E"/>', '#E7E1FF'),
};

const BALL = ['tennis', 'padel', 'badminton', 'squash', 'table_tennis', 'basketball', 'volleyball', 'football'];

function kind(v) {
  if (v.type === 'fitness_center') return 'gym';
  if ((v.sports || [])[0] === 'football') return 'pitch';
  if ((v.sports || []).some((x) => BALL.includes(x))) return 'court';
  return v.type === 'free_outdoor' ? 'park' : 'gym';
}

export function coverEl(v, cls = '') {
  const el = h('div', { class: ('cover ' + (cls === 'banner' ? 'wide' : cls)).trim() });
  el.innerHTML = (cls === 'thumb' ? MINI : SCENES)[kind(v)]; // только свои постоянные строки, данных пользователя здесь нет
  if (v.photo_v) {
    const image = h('img', { src: `/api/v1/venues/${v.id}/photo?v=${v.photo_v}`, alt: '', loading: 'lazy' });
    image.addEventListener('error', () => image.remove());
    el.append(image);
  }
  return el;
}
