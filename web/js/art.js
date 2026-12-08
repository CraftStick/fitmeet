// Контурные иллюстрации для главной и экрана входа.
const wrap = (cls, box, body) => { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<svg viewBox="${box}" width="100%" height="100%">${body}</svg>`; return el; };

export const bannerArt = () => wrap('art', '0 0 178 178', `<g stroke="#17151F" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">
  <g transform="rotate(-28 94 95)"><rect x="38" y="87" width="111" height="16" rx="8" fill="#fff"/><rect x="53" y="68" width="21" height="54" rx="8" fill="#DBF67A"/><rect x="114" y="68" width="21" height="54" rx="8" fill="#DBF67A"/></g>
  <path d="M123 31l6 11 13 2-9 9 2 13-12-6-11 6 2-13-9-9 13-2z" fill="#FFC061"/><circle cx="127" cy="135" r="18" fill="#FCE0F6"/><path d="M112 126q18 0 25 22M52 49v14m-7-7h14" fill="none"/></g>`);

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
