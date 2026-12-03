// Объёмные фигуры для баннера и плиток главной: рисуем сами, без картинок со стороны.
const wrap = (cls, box, body) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<svg viewBox="${box}" width="100%" height="100%">${body}</svg>`; return el; };
const grad = (id, a, b) => `<radialGradient id="${id}" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;

export const bannerArt = () => wrap('art', '0 0 178 222', `<defs>${grad('ba-o', '#FFD071', '#E97E0B')}${grad('ba-s', '#7C8793', '#262C38')}${grad('ba-m', '#EBDCE4', '#8F7886')}${grad('ba-g', '#BDB2AE', '#4F4644')}${grad('ba-y', '#FFF58A', '#D9B400')}
  <filter id="ba-f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>
  <ellipse cx="100" cy="204" rx="56" ry="9" fill="#3B2D86" opacity=".35" filter="url(#ba-f)"/>
  <g transform="rotate(-18 48 92)"><rect x="18" y="52" width="60" height="82" rx="30" fill="url(#ba-s)"/><ellipse cx="42" cy="91" rx="13" ry="20" fill="#1B2029"/></g>
  <g transform="rotate(28 108 48)"><rect x="70" y="14" width="80" height="66" rx="31" fill="url(#ba-o)"/><ellipse cx="108" cy="46" rx="18" ry="16" fill="#B85A00"/><ellipse cx="111" cy="48" rx="13" ry="12" fill="#E8760A"/></g>
  <circle cx="50" cy="160" r="23" fill="none" stroke="url(#ba-y)" stroke-width="14"/>
  <rect x="76" y="74" width="80" height="70" rx="29" transform="rotate(12 116 109)" fill="url(#ba-m)"/>
  <rect x="66" y="128" width="74" height="64" rx="26" transform="rotate(-10 103 160)" fill="url(#ba-g)"/>`);

export const tileArt = () => wrap('art', '0 0 92 92', `<defs>${grad('ta-p', '#FFF1E6', '#D9A98C')}${grad('ta-t', '#8DB5B0', '#2F5754')}</defs>
  <ellipse cx="58" cy="30" rx="28" ry="26" fill="url(#ta-p)"/><ellipse cx="56" cy="24" rx="19" ry="11" fill="#F3D5C2" opacity=".8"/>
  <circle cx="30" cy="62" r="21" fill="url(#ta-t)"/><path d="M12 54Q30 66 50 56M13 70Q30 80 47 72" fill="none" stroke="#244441" stroke-width="3"/>
  <circle cx="62" cy="70" r="14" fill="url(#ta-p)"/>`);
