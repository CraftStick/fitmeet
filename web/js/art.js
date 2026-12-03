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

// Прыгающий человек на экране входа.
export const jumperArt = () => wrap('jumper', '0 0 340 330', `<g fill="none" stroke="#17151F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M244 18l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1zM44 214l4 9 10 1-8 7 3 10-9-5-9 5 2-10-7-7 10-1zM40 112v16M32 120h16M312 84l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM64 150v14M57 157h14M72 150l-14 14M58 150l14 14"/>
  <circle cx="50" cy="186" r="5"/><circle cx="266" cy="112" r="5"/><circle cx="318" cy="276" r="5"/>
  <path d="M188 48v-26l22-5v26"/><ellipse cx="183" cy="49" rx="6" ry="4.5"/><ellipse cx="205" cy="44" rx="6" ry="4.5"/>
  <path d="M270 252l56-22-24 48-9-18zM293 260l33-30"/><path d="M262 262q-18 26-38 14t-8-18" stroke-dasharray="4 6"/><path d="M128 222q-20 40-4 58t42 14" stroke-dasharray="4 6"/>
  <path d="M312 150q12 16 4 34M324 144q18 22 6 48"/></g>
  <path d="M72 292q-20-2-16-18t20-12q4-18 22-12t14 18q20 0 18 16t-22 12q-8 12-22 6t-14-10z" fill="#fff" stroke="#17151F" stroke-width="2"/>
  <g stroke="#17151F" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
  <path d="M150 112L208 84l54-42 14 18-52 52-44 26z" fill="#FAD9EA"/><path d="M262 42l10-24 7 3-3 17 14-14 5 6-15 21z" fill="#FAD9EA"/>
  <path d="M196 214l64-6 30-34 20 14-38 54-70 4z" fill="#FAD9EA"/><path d="M284 168l22-2 8-24 26-6 2 16-22 8-10 30z" fill="#8FA89E"/>
  <path d="M168 226l2 62-4 26 26 2 6-30 4-62z" fill="#FAD9EA"/><path d="M168 276l30 2-4 40-30-2z" fill="#8FA89E"/><path d="M164 312l30 4q6 14-6 16h-42q-2-12 18-20z" fill="#7E968D"/>
  <path d="M140 176l92 2 36 30-18 30-42-12-8 20-48-10z" fill="#1D2440"/>
  <path d="M128 112q26-18 60-6l20 40 24 34q-42 20-92 4l4-38z" fill="#DBF67A"/>
  <path d="M130 120l-42 26-10-34 14-6 8 18 30-24z" fill="#FAD9EA"/><path d="M142 94l8 24 22-8-8-26z" fill="#FAD9EA"/>
  <circle cx="130" cy="68" r="36" fill="#FAD9EA"/>
  <path d="M96 76q-22-6-12-30 0-24 30-22 20-18 40 0 24 2 18 26-12-10-24-6-6 16-26 12-4 14-12 16-2-14-14 4z" fill="#C79AC0"/>
  <path d="M112 66q6 6 12 0M138 58q6 6 12 0M130 66l4 14-7 2M122 90q12 8 24-6" fill="none"/>
  </g>`);
