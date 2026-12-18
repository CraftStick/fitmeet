/* FitMeet v2 mockups. Vanilla JS, no dependencies. Edit tokens in styles.css; edit screens below. */
const screens = [];
const add = (id, group, title, note, render, opts = {}) => screens.push({ id, group, title, note, render, nav: opts.nav ?? null, fullbleed: opts.fullbleed ?? false });

const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const NAV = [
  ['home', 'Главная', '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>'],
  ['search', 'Поиск', '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'],
  ['chats', 'Чаты', '<path d="M4 5h16v11H8l-4 4z"/>'],
  ['schedule', 'Расписание', '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'],
  ['profile', 'Профиль', '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'],
];
const sideNav = (active) => `<aside class="side-nav"><div class="logo"><img src="../../web/icons/icon.svg" alt=""> FitMeet</div>${NAV.map(([k, label, d]) => `<button class="item ${active === k ? 'on' : ''}" data-mock-go="${k}">${svgIcon(d).replace('<svg ', '<svg class="sv" ')}<span>${label}</span>${k === 'chats' ? '<span class="badge-n">2</span>' : ''}</button>`).join('')}</aside>`;
const bottomNav = (active) => `<nav class="bottom-nav">${NAV.map(([k, label, d]) => `<button class="item ${active === k ? 'on' : ''}" data-mock-go="${k}" aria-label="${label}">${svgIcon(d)}${k === 'chats' ? '<span class="dotn">2</span>' : ''}</button>`).join('')}</nav>`;

const topbar = (title, extra = '', back = true) => `<div class="topbar">${back ? '<button class="back" aria-label="Назад">‹</button>' : ''}<h1>${title}</h1>${extra}</div>`;
const avatar = (initials, cls = '', size = '') => `<span class="avatar ${cls} ${size}">${initials}</span>`;
const rating = (n = 4.9, reviews = 24) => `<span class="rating"><span class="stars">${'★'.repeat(Math.round(n))}<span class="off">★</span></span>${n} · ${reviews}</span>`;
const price = (v) => `${v} €`;

const WEEK = ['14', '15', '16', '17', '18', '19', '20'];
const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const dayStrip = (dots = [0, 0, 1, 0, 1, 1, 0]) => `<a class="card week-strip" href="#">
  <div class="row between week-head"><h2>Эта неделя</h2><span class="link">Календарь</span></div>
  <div class="days">${WEEK.map((d, i) => `<span class="day ${i === 4 ? 'today' : ''}"><span>${weekDays[i]}</span><b>${d}</b><i class="${dots[i] ? 'on' : ''}"></i></span>`).join('')}</div>
</a>`;

const matchCTA = (compact = false) => `<a class="match-cta" href="#" data-mock-screen="match">
  <div class="match-copy"><h2>Подобрать занятие</h2><p>Укажите время и бюджет — покажем варианты рядом.</p><span class="match-start">Начать подбор <span>›</span></span></div>
  <img class="match-art" src="../../web/icons/court.svg" alt="">
</a>`;

const goalCard = (done = 2, total = 3) => `<a class="card week-goal" href="#" data-mock-screen="goal">
  <div class="goal-head"><h2>Цель недели</h2><span class="chev">›</span></div>
  <div class="goal-count"><b>${done}</b><span style="font-size:13px;color:var(--muted)"> / ${total}</span></div>
  <div class="goal-meter">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>
  <div class="small muted" style="font-size:12px">Проведено занятий</div>
</a>`;

const quickLinks = () => `<div class="card quick-links" style="margin:0">
  <a href="#"><span class="rnd">⌖</span>Карта</a>
  <a href="#"><span class="rnd">⌂</span>Площадки</a>
  <a href="#"><span class="rnd">▤</span>Заявки</a>
</div>`;

const planTiles = () => `<div class="section-head"><h2>Ваш план</h2></div>
<div class="plan-grid">
  <a class="tile main" href="#"><span class="tag">завтра · 19 дек.</span><div class="tname">Теннис</div><div class="when">18:00–19:00</div><div class="where">Tennis Club Mitte</div>
    <div class="who">${avatar('АМ', 'sage')}<span><small>Тренер</small><b>Анна Мюллер</b></span></div></a>
  <a class="tile second" href="#"><span class="tag">20 дек.</span><div class="tname">Функциональная тренировка</div><div class="when">19:00–20:00</div><div class="where">Boxring Kreuzberg</div>
    <div class="who">${avatar('ДК', 'pale')}<span><small>Тренер</small><b>Давид Кляйн</b></span></div></a>
</div>
${quickLinks()}`;

const stat3 = (a, b, c) => `<div class="card"><div class="stats"><div class="stat"><b>${a[0]}</b><span>${a[1]}</span></div><div class="stat"><b>${b[0]}</b><span>${b[1]}</span></div><div class="stat"><b>${c[0]}</b><span>${c[1]}</span></div></div></div>`;

// 01 login
add('login', 'Вход', 'Вход', 'Телефон → OTP-код. Dev-код показывается на экране.', () => `
<div class="auth">
  <div class="auth-lead">
    <div class="brand"><img src="../../web/icons/icon.svg" alt="">FitMeet</div>
    <img class="auth-art" src="../../web/icons/court.svg" alt="">
    <h1>Спорт рядом с вами</h1>
    <p class="authfoot">Войдите по номеру телефона — код придёт в SMS.</p>
  </div>
  <section class="auth-panel">
    <h2>Вход</h2>
    <label class="field"><span class="lbl">Телефон</span><span class="control" style="display:flex;gap:8px;align-items:center"><span>🇩🇪 +49</span><span class="muted">151 000 0010</span></span></label>
    <button class="btn">Получить код</button>
    <p class="small center" style="margin:12px 0 0;color:var(--brand-muted)">Продолжая, вы соглашаетесь с <u>офертой</u></p>
  </section>
</div>`, { fullbleed: true });

// 02 athlete home
add('athlete-home', 'Спортсмен', 'Главная — спортсмен', 'Подбор занятия — главное действие, цель недели компактно, ближайшие тренировки и подборки.', () => `
<div class="greeting-row">${avatar('АЛ', 'sage', 'lg')}<div class="grow"><div class="today">Сегодня, 18 декабря</div><h1>Александра</h1></div><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg><span class="cnt">3</span></button></div>
<div class="home-lead">${matchCTA()}${goalCard()}</div>
<div class="home-layout">
  <div>${dayStrip()}${planTiles()}${stat3(['2', 'Занятий'], ['120', 'Минут'], ['28 €', 'Потрачено'])}</div>
  <div>
    <div class="section-head"><h2>Рядом с вами</h2><span class="link">Все</span></div>
    <div class="hscroll">
      <a class="mini" href="#" data-mock-screen="trainer-card">${avatar('АМ', 'sage', 'lg')}<div class="clip" style="font-weight:700">Анна Мюллер</div><div class="small muted">Теннис · Падел</div><div class="row between"><span class="price small">40 €</span>${rating(4.9, 28)}</div></a>
      <a class="mini" href="#">${avatar('ДК', 'pale', 'lg')}<div class="clip" style="font-weight:700">Давид Кляйн</div><div class="small muted">Футбол</div><div class="row between"><span class="price small">25 €</span>${rating(4.7, 14)}</div></a>
    </div>
    <div class="section-head"><h2>Бесплатные площадки</h2><span class="link">Все</span></div>
    <div class="hscroll">
      <a class="mini" href="#"><div class="cover">🌳</div><div class="clip" style="font-weight:700">Tiergarten Spielwiese</div><div class="small muted">Футбол · Волейбол</div><div class="small muted">1,2 км от вас</div></a>
      <a class="mini" href="#"><div class="cover">🏟</div><div class="clip" style="font-weight:700">Volkspark Friedrichshain</div><div class="small muted">Бег · Воркаут</div><div class="small muted">3,8 км от вас</div></a>
    </div>
    <div class="card tipcard"><span class="ibox">⚡</span><div><div class="small muted">Совет дня</div><div style="font-size:13px;margin-top:2px">Перед силовой тренировкой сделайте 5 минут лёгкой разминки.</div></div></div>
  </div>
</div>`, { nav: 'home' });

// 03 search trainers
add('search-trainers', 'Спортсмен', 'Поиск — тренеры', 'Фильтры, карточки тренеров с рейтингом, ценой и расстоянием.', () => `
<div class="search-head"><div class="row between"><div><h1>Поиск</h1><div class="small muted">Берлин, Митте · 5 км</div></div><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button></div></div>
<div class="card flat" style="padding:12px;margin-bottom:12px"><div class="seg-inline"><button class="on">Тренеры</button><button data-mock-screen="search-map">Площадки</button><button data-mock-screen="search-map">Карта</button></div></div>
<div class="filters">
  <div class="chips nowrap"><span class="chip on">Теннис</span><span class="chip">Бег</span><span class="chip">Футбол</span><span class="chip">Плавание</span><span class="chip">Фитнес</span></div>
  <div class="filter-row"><select><option>до 5 км</option></select><select><option>зал и улица</option></select><select><option>любой уровень</option></select></div>
</div>
<p class="small muted" style="margin-bottom:10px">Нажмите на метку, чтобы открыть площадку.</p>
<div class="content-split">
  <div>
    <a class="card" href="#" data-mock-screen="trainer-card"><div class="person-card">${avatar('АМ', 'sage', 'lg')}<div class="grow"><div class="title">Анна Мюллер</div><div class="meta-line">Теннис · Падел · В зале и на улице</div><div class="bio">Высокий рейтинг у учеников · 6 лет опыта · с нуля до уверенной игры</div><div class="foot"><span class="price">40 € <span class="small muted">/ час</span></span>${rating(4.9, 28)}</div></div></div></a>
    <a class="card" href="#"><div class="person-card">${avatar('МР', 'pale', 'lg')}<div class="grow"><div class="title">Марко Росси</div><div class="meta-line">Теннис · Бег · На улице</div><div class="bio">Индивидуальные программы под цель · 4 года опыта · 1,4 км от вас</div><div class="foot"><span class="price">35 € <span class="small muted">/ час</span></span>${rating(4.8, 19)}</div></div></div></a>
    <a class="card" href="#"><div class="person-card">${avatar('СН', 'rose', 'lg')}<div class="grow"><div class="title">Сара Нойман</div><div class="meta-line">Фитнес · Плавание · В зале</div><div class="bio">Постепенная нагрузка и понятная техника · 7 лет опыта</div><div class="foot"><span class="price">32 € <span class="small muted">/ час</span></span>${rating(4.7, 12)}</div></div></div></a>
  </div>
  <div class="right-col">
    <div class="card flat"><div class="small muted" style="margin-bottom:8px">Ближайшее свободное время</div><div class="row wrap"><span class="chip on">Сегодня 18:00</span><span class="chip">Завтра 09:00</span><span class="chip">Завтра 18:00</span></div></div>
    <div class="card tipcard"><span class="ibox">◎</span><div><div style="font-weight:650;font-size:13.5px">Не знаете, с кем начать?</div><div class="small muted">Подберём занятие по времени и бюджету — покажем 2–3 варианта.</div><div style="margin-top:9px"><button class="btn sm" data-mock-screen="match" style="width:100%">Подобрать занятие</button></div></div></div>
  </div>
</div>`, { nav: 'search' });

// 04 map
add('search-map', 'Спортсмен', 'Поиск — карта', 'Leaflet + OSM: пользователь, площадки, легенда, карточка выбранной площадки.', () => `
<div class="search-head"><div class="row between"><div><h1>Карта площадок</h1><div class="small muted">Берлин, Митте · 5 км</div></div><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button></div></div>
<div class="card flat" style="padding:12px;margin-bottom:12px"><div class="seg-inline"><button data-mock-screen="search-trainers">Тренеры</button><button data-mock-screen="search-trainers">Площадки</button><button class="on">Карта</button></div></div>
<div class="content-split">
  <div>
    <div class="map-wrap">
      <svg class="map" viewBox="0 0 600 440" aria-hidden="true">
        <rect width="600" height="440" fill="#DDE7D8"/>
        <path d="M-40 300 C120 250 210 315 340 280 C430 255 520 295 640 250 L640 460 L-40 460Z" fill="#C6D7D9"/>
        <path d="M20 60 C130 20 240 95 360 50 C430 25 490 55 590 18" fill="none" stroke="#C3D3BE" stroke-width="28"/>
        <path d="M70 180 C150 140 210 160 270 110 C330 65 410 105 470 70" fill="none" stroke="#C3D3BE" stroke-width="44"/>
        <g stroke="#EEF2EA" stroke-width="10" fill="none"><path d="M-20 150 L620 170"/><path d="M160 -20 L190 460"/><path d="M-10 400 L320 200 L640 340"/><path d="M420 -10 L390 450"/></g>
        <g stroke="#D8E1D2" stroke-width="3" fill="none"><path d="M40 100 L560 95"/><path d="M270 -20 L300 460"/><path d="M-20 360 L600 380"/></g>
        <g fill="#B7CCB2" opacity=".8"><circle cx="120" cy="115" r="32"/><circle cx="148" cy="92" r="24"/><circle cx="470" cy="135" r="28"/><circle cx="515" cy="330" r="36"/></g>
      </svg>
      <div class="map-pin you" style="left:48%;top:46%"></div>
      <div class="map-pin" style="left:30%;top:31%"></div>
      <div class="map-pin" style="left:62%;top:56%"></div>
      <div class="map-pin" style="left:41%;top:68%"></div>
      <div class="map-pin unclaimed" style="left:72%;top:28%"></div>
      <div class="map-pin unclaimed" style="left:22%;top:61%"></div>
      <div class="map-note"><span class="ibox">🏟</span><div><b>Tennis Club Mitte</b><div class="muted small">Теннис · от 20 € / час · 1,4 км</div></div><span class="chev" style="margin-left:auto">›</span></div>
    </div>
    <div class="map-legend"><span><i style="background:var(--court-lime);border:1px solid var(--brand)"></i>Вы</span><span><i style="background:var(--brand)"></i>Можно записаться</span><span><i style="background:#8E8B99"></i>Из OpenStreetMap, без владельца</span></div>
    <p class="tiny muted" style="margin-top:8px">© OpenStreetMap</p>
  </div>
  <div class="right-col">
    <div class="card"><div class="row between" style="margin-bottom:6px"><b class="title">Tennis Club Mitte</b><span class="badge ok">Проверено</span></div><div class="small muted">Tennis Club Mitte · 1,4 км</div><div class="meta-line" style="margin:7px 0">Теннис · Падел · Закрытый корт</div><div class="row between" style="margin:10px 0"><span class="price">20 € / час</span>${rating(4.8, 15)}</div><div class="btns"><button class="btn sm" data-mock-screen="trainer-card" style="width:100%">Найти тренера здесь</button></div></div>
    <div class="card"><div class="row between"><div><b class="title">Padel Arena Berlin</b><div class="small muted">Падел · 2,6 км</div></div><span class="badge warn">Цена уточняется</span></div><div class="small muted" style="margin-top:6px">Площадка из OpenStreetMap. Владелец ещё не подтвердил цену.</div></div>
  </div>
</div>`, { nav: 'search' });

// 05 trainer card
add('trainer-card', 'Спортсмен', 'Карточка тренера', 'Профиль, условия, биография, отзывы и фиксированная панель записи.', () => `
${topbar('Карточка тренера', '<button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg></button>')}
<div class="profile-cover"><div class="court"></div></div>
<div class="profile-head"><div class="row between"><div>${avatar('АМ', 'sage', 'lg')}<h1>Анна Мюллер</h1><div class="meta-line">Теннис · Падел</div></div><div style="text-align:right">${rating(4.9, 28)}<div style="margin-top:5px"><span class="badge lime">В зале и на улице</span></div></div></div></div>
<div class="content-wide">
  <div class="card"><div class="bio-text">Помогаю уверенно выйти на корт: техника, тактика и удовольствие от игры. 6 лет опыта, работаю с нуля и с продолжающими.</div>
    <div class="condition-list" style="margin-top:10px"><span class="condition">С нуля</span><span class="condition">Продолжающие</span><span class="condition">Взрослые</span><span class="condition">Индивидуально</span></div></div>
  <div class="card flat"><div class="row between"><b>Условия</b><span class="small muted">Актуально</span></div><div class="kv" style="margin-top:8px"><dt>Опыт</dt><dd>6 лет</dd><dt>Район работы</dt><dd>Берлин, Митте</dd><dt>Пол клиентов</dt><dd>Любой</dd><dt>Уровни</dt><dd>С нуля, продолжающий</dd></div></div>
  <h2>Отзывы</h2>
  <div class="card review-card"><div class="row between"><div class="row"><span class="stars">★★★★★</span><b style="font-size:13px">Мария К.</b></div><span class="small muted">3 дня назад</span></div><p style="font-size:13px;margin:6px 0 0">Очень понятно объясняет технику, после двух занятий почувствовала уверенность на корте.</p></div>
  <div class="card review-card"><div class="row between"><div class="row"><span class="stars">★★★★<span class="off">★</span></span><b style="font-size:13px">Иван П.</b></div><span class="small muted">2 недели назад</span></div><p style="font-size:13px;margin:6px 0 0">Хорошая площадка и удобное время. Рекомендую для начинающих.</p></div>
</div>
<div class="footer-bar"><div class="price grow"><b>40 €</b><span>за час · Анна Мюллер</span></div><button class="btn sm ghost" aria-label="Написать">✉</button><button class="btn sm" data-mock-screen="booking" style="flex:1;max-width:220px">Записаться</button></div>`, { nav: null });

// 06 booking
add('booking', 'Спортсмен', 'Бронирование', 'Явный выбор слота, длительность и повтор; первый слот не подставляется автоматически.', () => `
${topbar('Запись к тренеру')}
<div class="content-split">
  <div>
    <div class="card flat" style="padding:13px 14px;margin-bottom:12px"><div class="row">${avatar('АМ', 'sage')}<div class="grow"><b>Анна Мюллер</b><div class="small muted">Теннис · 40 € / час</div></div><span class="badge ok">Проверено</span></div></div>
    <div class="card">
      <label class="field"><span class="lbl">Вид спорта</span><select><option>Теннис</option><option>Падел</option></select></label>
      <label class="field"><span class="lbl">Площадка</span><select><option>Tennis Club Mitte · 20 € / час</option><option>Без площадки</option></select></label>
      <div class="field-row"><label class="field"><span class="lbl">Длительность</span><select><option>60 минут</option><option>90 минут</option></select></label><label class="field"><span class="lbl">Повтор</span><select><option>Разовое занятие</option><option>4 недели</option></select></label></div>
      <div class="row between" style="margin:10px 0 6px"><label class="f" style="margin:0">Дата</label><span class="small muted">Декабрь 2026</span></div>
      <div class="chips nowrap"><span class="chip">Чт 17</span><span class="chip">Пт 18</span><span class="chip on">Сб 19</span><span class="chip">Вс 20</span><span class="chip">Пн 21</span><span class="chip">Вт 22</span></div>
      <label class="f" style="margin-top:14px">Время</label>
      <div class="slots-grid"><button class="off">09:00</button><button>10:00</button><button class="off">11:00</button><button class="off">12:00</button><button>13:00</button><button>14:00</button><button class="on">18:00</button><button>19:00</button></div>
      <p class="small muted" style="margin:0 0 10px">Выберите день и время начала занятия.</p>
      <div class="notice">Это время больше недоступно. Выберите другое.</div>
    </div>
  </div>
  <div class="right-col">
    <div class="card"><div class="row between"><b>Итого</b><span class="price" style="font-size:21px">60 €</span></div><div class="kv" style="margin:10px 0"><dt>Тренер</dt><dd>40 €</dd><dt>Площадка</dt><dd>20 €</dd><dt>Занятие</dt><dd>Сб, 19 дек · 18:00</dd></div><div class="small muted">Оплата после согласования заявки тренером и площадкой.</div></div>
    <div class="card flat"><b class="title">Что дальше</b><div class="small muted" style="margin-top:6px">Тренер и площадка подтвердят время. Вы увидите заявку в разделе «Заявки».</div></div>
  </div>
</div>
<div class="footer-bar" style="padding-top:10px"><button class="btn">Отправить заявку</button></div>`, { nav: null });

// 07 match
add('match', 'Спортсмен', 'Подбор занятия', 'Время и бюджет → варианты с разбивкой цены.', () => `
${topbar('Подбор занятия')}
<div class="content-split">
  <form class="card" onsubmit="return false">
    <label class="field"><span class="lbl">Вид спорта</span><select><option>Любой вид спорта</option><option>Теннис</option></select></label>
    <label class="field"><span class="lbl">День</span><input type="date" value="2026-12-19"></label>
    <div class="field-row"><label class="field"><span class="lbl">Свободен с</span><input type="time" value="18:00"></label><label class="field"><span class="lbl">До</span><input type="time" value="20:00"></label></div>
    <div class="field-row"><label class="field"><span class="lbl">Бюджет (€)</span><input type="number" value="50"></label><label class="field"><span class="lbl">Радиус (км)</span><input type="number" value="5"></label></div>
    <button class="btn" type="button">Найти вариант</button>
  </form>
  <div class="right-col">
    <div class="notice">Бюджет был немного увеличен: найдены варианты рядом.</div>
    <a class="card match-option" href="#" data-mock-screen="booking"><div class="row between"><span class="badge lime">18:00–19:00</span><span class="price">60 €</span></div><div class="title" style="font-weight:700">Теннис · Анна Мюллер</div><div class="small muted">Tennis Club Mitte · 1,4 км · 19 декабря</div><div class="small muted">Тренер 40 € · площадка 20 €</div></a>
    <a class="card match-option" href="#"><div class="row between"><span class="badge lime">19:00–20:00</span><span class="price">35 €</span></div><div class="title" style="font-weight:700">Бег · Марко Росси</div><div class="small muted">Tiergarten Spielwiese · 2,1 км · 19 декабря</div><div class="small muted">Тренер 35 € · площадка бесплатно</div></a>
  </div>
</div>`, { nav: null });

// 08 requests list
add('requests', 'Спортсмен', 'Заявки', 'Статусы, кто ждёт действия, ближайшие даты и переход к деталям.', () => `
<div class="row between" style="margin-bottom:12px"><h1 style="margin:0">Заявки</h1><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/></svg><span class="cnt">3</span></button></div>
<div class="card flat" style="padding:12px;margin-bottom:12px"><div class="seg-inline"><button class="on">Все</button><button>Ждут меня</button><button>Активные</button><button>Завершённые</button></div></div>
<a class="card request-row" href="#" data-mock-screen="request-detail"><span class="rign">🎾</span><div class="grow"><div class="row between"><div class="title">Теннис · 19 дек, 18:00</div><span class="badge warn">Нужно ваше решение</span></div><div class="sub">Анна Мюллер · Tennis Club Mitte · 60 минут · 60 €</div><div class="row" style="margin-top:7px;gap:6px"><span class="badge">Ожидается подтверждение тренера</span></div></div><span class="chev">›</span></a>
<a class="card request-row" href="#"><span class="rign">🏃</span><div class="grow"><div class="row between"><div class="title">Бег · 20 дек, 09:00</div><span class="badge ok">Подтверждено</span></div><div class="sub">Марко Росси · Tiergarten Spielwiese · 60 минут · 35 €</div><div class="row" style="margin-top:7px;gap:6px"><span class="badge">Оплата после занятия</span></div></div><span class="chev">›</span></a>
<a class="card request-row" href="#"><span class="rign">🤸</span><div class="grow"><div class="row between"><div class="title">Фитнес · 18 дек, 19:00</div><span class="badge warn">Ждёт площадку</span></div><div class="sub">Давид Кляйн · Boxring Kreuzberg · 60 минут · 45 €</div></div><span class="chev">›</span></a>
<a class="card request-row" href="#"><span class="rign">🏊</span><div class="grow"><div class="row between"><div class="title">Плавание · 17 дек, 10:00</div><span class="badge bad">Отклонено</span></div><div class="sub">Олег Петров · Schwimmhalle Mitte · 45 минут · 30 €</div></div><span class="chev">›</span></a>
<a class="card request-row" href="#"><span class="rign">🎾</span><div class="grow"><div class="row between"><div class="title">Теннис · 9 дек, 18:00</div><span class="badge">Завершено</span></div><div class="sub">Анна Мюллер · Tennis Club Mitte · 60 минут · 60 €</div></div><span class="chev">›</span></a>`, { nav: 'profile' });

// 09 request detail
add('request-detail', 'Спортсмен', 'Заявка — детали', 'Сначала предложенное время и детали, затем действия.', () => `
${topbar('Заявка', '<span class="badge warn">Нужно ваше решение</span>')}
<div class="content-wide">
  <div class="card flat"><div class="row between"><b>Теннис · 19 декабря, 18:00</b><span class="price">60 €</span></div>
    <div class="flow"><i class="done"></i><i class="now"></i><i></i><i></i></div>
    <div class="small muted">Тренер предложил другое время. Подтвердите или отклоните предложение.</div></div>
  <div class="card"><div class="row between"><span class="badge warn">Предложено тренером</span><span class="small muted">Анна Мюллер</span></div>
    <div style="font-size:20px;font-weight:750;letter-spacing:-.03em;margin:9px 0 2px">19 декабря, 18:00–19:00</div><div class="small muted">Вместо 18 декабря, 17:00. Спортсмен ещё не ответил.</div></div>
  <div class="card"><div class="row between"><b>Детали</b><span class="small muted">Заявка № 16</span></div>
    <dl class="kv" style="margin-top:10px"><dt>Спорт</dt><dd>Теннис</dd><dt>Тренер</dt><dd>Анна Мюллер</dd><dt>Площадка</dt><dd>Tennis Club Mitte</dd><dt>Дата</dt><dd>18 дек · 17:00</dd><dt>Длительность</dt><dd>60 минут</dd><dt>Повтор</dt><dd>Разовое</dd><dt>Тренер</dt><dd>40 €</dd><dt>Площадка</dt><dd>20 €</dd></dl></div>
  <h2>Участники</h2>
  <div class="card"><div class="row between"><div class="row">${avatar('АМ', 'sage')}<div><b style="font-size:13.5px">Анна Мюллер</b><div class="small muted">Тренер · предложила время</div></div></div><span class="small muted">1 ч назад</span></div><div class="small" style="margin-top:8px">«В 17:00 корт занят, могу провести в 18:00»</div></div>
  <div class="card"><div class="row between"><div class="row">${avatar('TС')}<div><b style="font-size:13.5px">Tennis Club Mitte</b><div class="small muted">Площадка · ждёт ответа</div></div></div><span class="small muted">—</span></div></div>
  <div class="card flat"><b class="title">Действия</b><div class="btns" style="margin-top:10px"><button class="btn">Принять 18:00</button><button class="btn ghost">Отклонить и выбрать другое время</button></div><div class="small muted" style="margin-top:8px">Изменения увидят все участники заявки.</div></div>
</div>`, { nav: null });

// 10 chats list
add('chats', 'Спортсмен', 'Чаты', 'Список диалогов, непрочитанные, закрепление, последнее сообщение.', () => `
<div class="row between" style="margin-bottom:12px"><h1 style="margin:0">Чаты</h1><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg><span class="cnt">3</span></button></div>
<a class="card chat-card" href="#" data-mock-screen="chat">${avatar('АМ', 'sage', 'lg')}<div class="grow"><div class="row between"><div class="row" style="gap:6px"><b>Анна Мюллер</b><span class="badge" style="padding:2px 6px">закреплён</span></div><span class="time">12:14</span></div><div class="row between"><span class="last clip">Добрый день! Да, ракетки есть. Корт свободен в пятницу.</span><span class="cnt-badge">2</span></div></div></a>
<a class="card chat-card" href="#">${avatar('МР', 'pale', 'lg')}<div class="grow"><div class="row between"><b>Марко Росси</b><span class="time">вчера</span></div><div class="row between"><span class="last clip">Отлично, я запишусь через приложение.</span></div></div></a>
<a class="card chat-card" href="#">${avatar('TC', 'rose', 'lg')}<div class="grow"><div class="row between"><b>Tennis Club Mitte</b><span class="time">2 дн.</span></div><div class="row between"><span class="last clip">Корт уже свободен в расписании, бронируйте через заявку.</span></div></div></a>
<div class="notice">Чат доступен с опубликованным тренером или участником общей заявки.</div>`, { nav: 'chats' });

// 11 chat detail
add('chat', 'Спортсмен', 'Диалог', 'Сообщения, статус собеседника, поле ввода.', () => `
<div class="chathead"><button class="back">‹</button>${avatar('АМ', 'sage')}<div class="grow"><b>Анна Мюллер</b><span class="chatstatus">была в сети 12:14</span></div><button class="icon-btn" aria-label="Действия"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></button></div>
<div class="card flat" style="padding:12px 14px;margin-bottom:10px"><div class="row between"><span class="small">Теннис · 19 дек, 18:00</span><span class="badge warn">Нужно ваше решение</span></div></div>
<div class="msgs">
  <div class="daysep">Сегодня</div>
  <div class="bubble them">Добрый день! На пятницу нужен корт на 90 минут, ракетки можно взять напрокат?<i>11:48</i></div>
  <div class="bubble me">Здравствуйте! Да, ракетки есть. Корт свободен с 18:00, подойдёт?<i>11:52</i></div>
  <div class="bubble them">Да, отлично. Тогда отправляю заявку на 18:00.<i>12:10</i></div>
  <div class="bubble me">Хорошо, буду ждать.<i>12:14</i></div>
</div>
<div class="composer"><input placeholder="Сообщение"><button aria-label="Отправить">➤</button></div>`, { nav: null });

// 12 schedule
add('schedule', 'Спортсмен', 'Расписание', 'Месяц, точки по статусам, детали выбранного дня.', () => {
  const first = new Date(2026, 11, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<button class="calcell empty"></button>');
  for (let d = 1; d <= 31; d++) {
    const cls = d === 18 ? 'today sel' : '';
    const dots = [18, 19, 20, 22].includes(d);
    cells.push(`<button class="calcell ${cls}"><span>${d}</span>${dots ? '<span class="dots"><i class="dot"></i></span>' : ''}</button>`);
  }
  return `${topbar('Расписание', '', false)}
<div class="content-split">
  <div class="card cal"><div class="calhead"><button class="calnav">‹</button><b>декабрь 2026</b><button class="calnav">›</button><button class="caltoday">Сегодня</button></div>
    <div class="calgrid">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((d) => `<div class="calwd">${d}</div>`).join('')}${cells.join('')}</div>
    <div class="row between" style="margin-top:10px"><span class="small muted"><i class="dot" style="display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--accent);margin-right:4px"></i>Есть занятия</span><span class="small muted">Выбран день: 18 декабря</span></div>
  </div>
  <div class="right-col">
    <h2 style="margin:0 0 8px">Пятница, 18 декабря</h2>
    <div class="card"><div class="row between"><b>Теннис</b><span class="badge ok">Подтверждено</span></div><dl class="kv" style="margin-top:8px"><dt>Время</dt><dd>18:00–19:00 · 60 мин</dd><dt>Тренер</dt><dd>Анна Мюллер</dd><dt>Площадка</dt><dd>Tennis Club Mitte</dd></dl><div class="btns two" style="margin-top:10px"><button class="btn sm ghost">Детали</button><button class="btn sm">Отменить</button></div></div>
    <div class="card"><div class="row between"><b>Функциональная тренировка</b><span class="badge ok">Подтверждено</span></div><dl class="kv" style="margin-top:8px"><dt>Время</dt><dd>19:00–20:00 · 60 мин</dd><dt>Тренер</dt><dd>Давид Кляйн</dd><dt>Площадка</dt><dd>Boxring Kreuzberg</dd></dl><div class="btns two" style="margin-top:10px"><button class="btn sm ghost">Детали</button><button class="btn sm">Отменить</button></div></div>
  </div>
</div>`, { nav: 'schedule' };
});

// 13 goal
add('goal', 'Спортсмен', 'Цель и прогресс', 'Недельная цель, серии и графики за 8 недель.', () => `
${topbar('Цель и прогресс', '<span class="badge lime">2 из 3</span>')}
<div class="content-split">
  <div>
    <div class="hero"><div class="muted small">Цель недели</div><div class="goal-big"><b>2</b><span>/ 3</span></div><div style="font-weight:650">Проведено занятий</div><div class="small" style="opacity:.78;margin-top:5px">Ещё одно занятие до выполнения цели. Начните с подбора удобного времени.</div><button class="btn">Подобрать занятие</button></div>
    <h2>График за 8 недель</h2>
    <div class="card"><div class="row between" style="align-items:flex-end;height:150px;gap:7px;padding:8px 4px 0">${[4,6,3,7,5,8,4,6].map((h, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end"><div style="width:100%;height:${h * 10}%;border-radius:7px;background:${i === 7 ? 'var(--accent)' : 'var(--soft)'}"></div><span class="tiny muted">${WEEK[i]}</span></div>`).join('')}</div></div>
  </div>
  <div class="right-col">
    <div class="card"><div class="times" style="display:flex;justify-content:center;padding:4px 0 0"><svg class="gauge" viewBox="0 0 240 140" aria-hidden="true"><path d="M24 120 A96 96 0 0 1 216 120" fill="none" stroke="var(--line)" stroke-width="16" stroke-linecap="round"/><path d="M24 120 A96 96 0 0 1 216 120" fill="none" stroke="var(--accent)" stroke-width="16" stroke-linecap="round" stroke-dasharray="201 302"/></svg></div><div class="center"><b style="font-size:28px;letter-spacing:-.04em">67%</b><div class="small muted">Недельная серия · 4 недели подряд</div></div></div>
    ${stat3(['28', 'Занятий всего'], ['1 740', 'Минут'], ['1 040 €', 'Потрачено'])}
  </div>
</div>`, { nav: null });

// 14 wallet
add('wallet', 'Спортсмен', 'Кошелёк / платежи', 'История платежей; у тренера и площадки — баланс и вывод.', () => `
${topbar('Мои платежи')}
<div class="content-split">
  <div>
    <div class="card flat" style="padding:12px;margin-bottom:12px"><div class="seg-inline"><button class="on">Мои платежи</button><button>История</button></div></div>
    <div class="card"><div class="stats two" style="grid-template-columns:1fr 1fr"><div class="stat"><b>68 €</b><span>Оплачено</span></div><div class="stat"><b>28 €</b><span>Впереди</span></div></div></div>
    <div class="card item-row"><div class="row">${avatar('АМ', 'sage')}<div><div class="title">Теннис</div><div class="sub">Анна Мюллер · 19 дек, 18:00</div></div></div><div style="text-align:right"><div class="price">−60 €</div><div class="sub">Оплата после занятия</div></div></div>
    <div class="card item-row"><div class="row">${avatar('МР', 'pale')}<div><div class="title">Бег</div><div class="sub">Марко Росси · 12 дек, 09:00</div></div></div><div style="text-align:right"><div class="price">−35 €</div><div class="sub">Списано</div></div></div>
    <div class="card item-row"><div class="row">${avatar('ОП', 'rose')}<div><div class="title">Плавание</div><div class="sub">Олег Петров · 5 дек, 10:00</div></div></div><div style="text-align:right"><div class="price">−30 €</div><div class="sub">Списано</div></div></div>
  </div>
  <div class="right-col">
    <div class="hero wallethero"><div class="muted small">Доступно к выводу</div><div class="bigsum">240 €</div><button class="btn">Вывести средства</button><div class="small" style="opacity:.72;margin-top:8px">Минимальная сумма вывода 10 €</div></div>
    <div class="card"><div class="small muted">Как это работает</div><div class="bio-text" style="font-size:13px;margin-top:6px">Занятие засчитывается после проведения. Отмена менее чем за 24 часа также оплачивается.</div></div>
  </div>
</div>`, { nav: null });

// 15 profile
add('profile', 'Спортсмен', 'Профиль', 'Профиль, роли, переходы в настройки и кабинеты.', () => `
<div class="row between" style="margin-bottom:12px"><h1 style="margin:0">Профиль</h1><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3.9a7 7 0 0 0-1.7-1L14.5 3h-4l-.4 2.5a7 7 0 0 0-1.7 1L6 5.6 4 9l2 1.5a7 7 0 0 0 0 2L4 14l2 3.4 2.4-.9a7 7 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7 7 0 0 0 1.7-1l2.3.9 2-3.4-2-1.5c.1-.3.1-.7.1-1Z"/></svg></button></div>
<div class="content-split">
  <div>
    <div class="profile-hero">${avatar('АЛ')}<div class="grow"><h1>Александра Лебедева</h1><div class="sub">Спортсмен · +49 151 000 0010</div></div><button class="icon-btn" style="background:rgba(255,255,255,.14);color:inherit;box-shadow:none;width:34px;height:34px">✎</button></div>
    <div class="card"><div class="row between"><span>Уровень подготовки</span><span class="badge">С нуля</span></div><div class="divider"></div><div class="row between"><span>Пол</span><span class="badge">Не указан</span></div><div class="divider"></div><div class="row between"><span>Город поиска</span><span class="badge lime">Берлин</span></div></div>
    <div class="section-head"><h2>Мои роли</h2></div>
    <div class="card row between"><div><b>Стать тренером</b><div class="small muted">Создайте кабинет тренера, чтобы принимать заявки</div></div><span class="chev">›</span></div>
    <div class="card row between"><div><b>Добавить площадку</b><div class="small muted">Предложите место или подтвердите владение из OpenStreetMap</div></div><span class="chev">›</span></div>
  </div>
  <div class="right-col">
    <a class="card settings-row" href="#"><span class="sico">⚙</span><div class="grow"><b>Настройки</b><small>Язык, валюта, тема, уведомления</small></div><span class="chev">›</span></a>
    <a class="card settings-row" href="#" data-mock-screen="settings"><span class="sico">▤</span><div class="grow"><b>Оферта</b><small>Условия использования сервиса</small></div><span class="chev">›</span></a>
    <a class="card settings-row" href="#"><span class="sico">◈</span><div class="grow"><b>Уведомления</b><small>Лента событий и каналы доставки</small></div><span class="chev">›</span></a>
    <div class="card settings-row"><span class="sico" style="color:var(--red)">↪</span><div class="grow"><b style="color:var(--red)">Выйти</b><small>Завершить сеанс на этом устройстве</small></div></div>
  </div>
</div>`, { nav: 'profile' });

// 16 settings
add('settings', 'Спортсмен', 'Настройки', 'Язык, валюта, тема, местоположение, уведомления и оферта.', () => `
${topbar('Настройки')}
<div class="content-wide" style="max-width:640px">
  <div class="card"><div class="small muted" style="margin-bottom:8px">Язык интерфейса</div><div class="chips"><span class="chip on">Русский</span><span class="chip">English</span><span class="chip">Deutsch</span></div></div>
  <div class="card"><div class="row between"><div><b>Валюта</b><div class="small muted">Цены показываются в выбранной валюте</div></div><select style="width:110px"><option>EUR €</option><option>USD $</option><option>RUB ₽</option></select></div><div class="divider"></div><div class="row between"><div><b>Тема</b><div class="small muted">Светлая, тёмная или как в системе</div></div><select style="width:120px"><option>Как в системе</option><option>Светлая</option><option>Тёмная</option></select></div></div>
  <div class="card"><div class="row between"><div><b>Местоположение</b><div class="small muted">Используется для поиска рядом</div></div><span class="badge lime">Берлин</span></div>
    <div class="divider"></div><div class="row between"><div><b>Уведомления</b><div class="small muted">Push, e-mail и группы событий</div></div><span class="chev">›</span></div></div>
  <div class="section-head"><h2>Документы</h2></div>
  <div class="card settings-row"><span class="sico">▤</span><div class="grow"><b>Оферта</b><small>Условия использования сервиса</small></div><span class="chev">›</span></div>
  <div class="card settings-row" style="padding:12px 14px"><span class="sico" style="color:var(--red)">↪</span><div class="grow"><b style="color:var(--red)">Выйти</b></div></div>
</div>`, { nav: null });

// 17 offer
add('offer', 'Спортсмен', 'Оферта', 'Заглушка: кнопка в настройках уже есть, текст будет добавлен позже.', () => `
${topbar('Оферта')}
<div class="content-wide" style="max-width:640px">
  <div class="card"><h2 style="margin-top:0">Оферта</h2><p class="muted" style="margin:0">Текст оферты скоро появится.</p></div>
</div>`, { nav: null });

// 18 trainer home
add('trainer-home', 'Тренер', 'Главная — тренер', 'Доступный доход, ожидающие заявки, расписание, быстрые действия, отзывы.', () => `
<div class="greeting-row">${avatar('АМ', 'sage', 'lg')}<div class="grow"><div class="today">Сегодня, 18 декабря</div><h1>Анна</h1></div><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg><span class="cnt">4</span></button></div>
<div class="hero" style="position:relative;overflow:hidden"><img src="../../web/icons/court.svg" alt="" style="position:absolute;right:-40px;top:-10px;width:180px;opacity:.55;pointer-events:none"><div class="muted small">Доступно к выводу</div><div class="bigsum" style="font-size:38px;font-weight:750;letter-spacing:-.05em;margin:4px 0 4px">240 €</div><div class="small" style="opacity:.75">Вывести средства →</div></div>
<div class="home-layout"><div>
  ${dayStrip([0, 1, 1, 0, 1, 1, 0])}
  <div class="section-head"><h2>Ждут вашего ответа</h2><span class="badge warn">2</span></div>
  <a class="card request-row" href="#" data-mock-screen="request-detail"><span class="rign">🎾</span><div class="grow"><div class="row between"><div class="title">Теннис · 19 дек, 18:00</div><span class="badge warn">Нужно ваше решение</span></div><div class="sub">Александра Лебедева · Tennis Club Mitte</div></div><span class="chev">›</span></a>
  <a class="card request-row" href="#"><span class="rign">🏃</span><div class="grow"><div class="row between"><div class="title">Бег · 20 дек, 09:00</div><span class="badge warn">Нужно ваше решение</span></div><div class="sub">Иван Крафт · Tiergarten Spielwiese</div></div><span class="chev">›</span></a>
  <div class="card quick-links" style="margin-top:2px;grid-template-columns:repeat(3,1fr)">
    <a href="#"><span class="rnd">▤</span>Заявки</a><a href="#"><span class="rnd">◷</span>Свободное время</a><a href="#"><span class="rnd">€</span>Кошелёк</a>
  </div>
</div><div>
  <div class="section-head"><h2>Отзывы</h2><span class="link">Карточка</span></div>
  <div class="card review-card"><div class="row between"><span class="stars">★★★★★</span><span class="small muted">3 дн. назад</span></div><p style="font-size:13px;margin:6px 0 0">Очень понятно объясняет технику, после двух занятий почувствовала уверенность на корте.</p></div>
  <div class="card review-card"><div class="row between"><span class="stars">★★★★<span class="off">★</span></span><span class="small muted">2 нед. назад</span></div><p style="font-size:13px;margin:6px 0 0">Хорошая площадка и удобное время. Рекомендую для начинающих.</p></div>
</div></div>`, { nav: 'home' });

// 19 trainer profile
add('trainer-profile', 'Тренер', 'Кабинет тренера', 'Профиль тренера, условия, цена, районы и расписание доступности.', () => `
${topbar('Кабинет тренера', '<span class="badge ok">Опубликован</span>')}
<div class="content-split">
  <div>
    <div class="card flat"><div class="row between"><span>Статус</span><span><span class="badge ok" style="margin-right:6px">✓ Проверен лично</span><span class="badge ok">Опубликован</span></span></div></div>
    <div class="card">
      <label class="field"><span class="lbl">Виды спорта</span><div class="chips"><span class="chip on">Теннис</span><span class="chip on">Падел</span><span class="chip">Бег</span><span class="chip">Фитнес</span></div></label>
      <label class="field"><span class="lbl">О себе</span><textarea rows="4">Помогаю уверенно выйти на корт: техника, тактика и удовольствие от игры. 6 лет опыта, работаю с нуля и с продолжающими.</textarea></label>
      <div class="field-row"><label class="field"><span class="lbl">Опыт</span><select><option>6 лет</option></select></label><label class="field"><span class="lbl">Цена за час, €</span><input type="number" value="40"></label></div>
      <div class="field-row"><label class="field"><span class="lbl">Радиус, км</span><input type="number" value="5"></label><label class="field"><span class="lbl">Район работы</span><input type="text" value="Берлин, Митте"></label></div>
      <label class="field"><span class="lbl">Где тренируете</span><div class="chips"><span class="chip on">В зале</span><span class="chip on">На улице</span></div></label>
      <label class="field"><span class="lbl">С кем занимаетесь</span><div class="chips"><span class="chip on">С нуля</span><span class="chip on">Продолжающие</span><span class="chip">Опытные</span></div></label>
      <label class="field"><span class="lbl">Пол клиентов</span><select><option>Любой</option><option>Только женщины</option><option>Только мужчины</option></select></label>
      <button class="btn">Сохранить</button>
    </div>
  </div>
  <div class="right-col">
    <div class="card"><div class="row between"><b>Расписание доступности</b><span class="small muted">Europe/Berlin</span></div><div class="avail-grid">${weekDays.map((d, i) => `<div>${d}<span class="${i < 6 ? 'on' : ''}"></span></div>`).join('')}</div><div class="small muted" style="margin-top:8px">Ежедневно 07:00–23:00 · можно менять по дням</div></div>
    <div class="card"><div class="row between"><b>Следующие шаги</b><span class="badge warn">0 из 2</span></div><div class="bio-text" style="font-size:13px;margin-top:6px">Проверьте расписание и отправьте карточку на модерацию. Мы свяжемся с вами для личной проверки.</div></div>
  </div>
</div>`, { nav: null });

// 20 venue home
add('venue-home', 'Площадка', 'Главная — площадка', 'Доход, заявки площадки, сегодняшние занятия и свои места.', () => `
<div class="greeting-row">${avatar('TС', 'rose', 'lg')}<div class="grow"><div class="today">Сегодня, 18 декабря</div><h1>Tennis Club Mitte</h1></div><button class="icon-btn"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg><span class="cnt">3</span></button></div>
<div class="hero" style="position:relative;overflow:hidden"><div class="muted small">Доступно к выводу</div><div class="bigsum" style="font-size:38px;font-weight:750;letter-spacing:-.05em;margin:4px 0">180 €</div><div class="small" style="opacity:.75">Вывести средства →</div></div>
<div class="home-layout"><div>
  ${dayStrip([0, 1, 1, 0, 1, 1, 0])}
  <div class="section-head"><h2>Ждут вашего ответа</h2><span class="badge warn">1</span></div>
  <a class="card request-row" href="#" data-mock-screen="request-detail"><span class="rign">🎾</span><div class="grow"><div class="row between"><div class="title">Теннис · 19 дек, 18:00</div><span class="badge warn">Нужно ваше решение</span></div><div class="sub">Tennis Club Mitte · Александра Лебедева</div></div><span class="chev">›</span></a>
  <div class="section-head"><h2>Сегодня</h2></div>
  <div class="card"><div class="row between" style="padding:4px 0"><b>18:00</b><span class="grow">Tennis Club Mitte · Александра Лебедева</span><span class="small muted">Теннис</span></div><div class="divider"></div><div class="row between" style="padding:4px 0"><b>19:00</b><span class="grow">Boxring Kreuzberg · Давид Кляйн</span><span class="small muted">Фитнес</span></div></div>
</div><div>
  <div class="section-head"><h2>Мои площадки</h2><span class="link">Все</span></div>
  <a class="card" href="#" data-mock-screen="my-venues"><div class="row between"><b>Tennis Club Mitte</b><span class="badge ok">Опубликована</span></div><div class="small muted">Платная · Митте · 20 € / час</div><div class="row between" style="margin-top:8px"><span class="small muted">28 отзывов</span><span class="stars">★★★★★</span></div></a>
  <div class="card"><div class="row between"><b>Neue Sporthalle am Park</b><span class="badge warn">На модерации</span></div><div class="small muted">Фитнес-центр · Пренцлауэр Берг</div></div>
  <div class="card flat"><div class="row between"><div><b>Добавить площадку</b><div class="small muted">Платную или бесплатную уличную</div></div><span class="chev">›</span></div></div>
</div></div>`, { nav: 'home' });

// 21 my venues
add('my-venues', 'Площадка', 'Мои площадки', 'Список своих площадок со статусами и поиском.', () => `
${topbar('Кабинет площадок')}
<div class="content-wide" style="max-width:720px">
  <div class="btns two" style="margin-bottom:12px"><button class="btn">+ Добавить площадку</button><button class="btn ghost">Открыть заявки</button></div>
  <div class="card" style="padding:13px 14px"><label class="field" style="margin:0"><span class="lbl">Поиск по названию или адресу</span><input type="search" placeholder="Tennis Club"></label></div>
  <a class="card" href="#"><div class="row between"><b class="title">Tennis Club Mitte</b><span class="badge ok">Опубликована</span></div><div class="small muted">Платная · Митте · 20 € / час</div><div class="row between" style="margin-top:6px"><span class="small muted">28 отзывов</span>${rating(4.8, 28)}</div></a>
  <a class="card" href="#"><div class="row between"><b class="title">Neue Sporthalle am Park</b><span class="badge warn">На модерации</span></div><div class="small muted">Фитнес-центр · Пренцлауэр Берг · 3 400 кв. м</div></a>
  <a class="card" href="#"><div class="row between"><b class="title">Volkspark Friedrichshain</b><span class="badge">Бесплатная уличная</span></div><div class="small muted">Бег, Воркаут · 3,8 км от вас</div></a>
</div>`, { nav: null });

// 22 admin
add('admin-venues', 'Администратор', 'Админка — модерация', 'Очереди модерации, карточки на проверке, действия и очные проверки.', () => `
${topbar('Админ-панель', '<span class="badge warn">6 задач</span>')}
<div class="content-wide">
  <div class="tabs"><span class="chip on">Площадки 2</span><span class="chip">Тренеры 1</span><span class="chip">Владение 1</span><span class="chip">Отзывы 2</span><span class="chip">Выплаты 3</span><span class="chip">Проверки 2</span></div>
  <div class="content-split">
    <div>
      <div class="card mod-card"><div class="mod-head"><span class="mod-thumb">🏟</span><div class="grow"><div class="row between"><div class="mod-title">Neue Sporthalle am Park</div><span class="badge warn">На проверке</span></div><div class="mod-sub">Фитнес-центр · Пренцлауэр Берг · 1 900 €/час · Фитнес, Баскетбол</div></div></div><div class="row wrap" style="gap:7px"><span class="chip" style="font-size:11px;padding:5px 8px">Фото</span><span class="chip" style="font-size:11px;padding:5px 8px">Документы</span><span class="chip" style="font-size:11px;padding:5px 8px">Не та категория</span></div><div class="row" style="margin-top:10px"><input placeholder="Курьер-партнёр" style="flex:1;font-size:12px;padding:8px 10px"><button class="btn sm ghost">Назначить визит</button></div><div class="btns two" style="margin-top:9px"><button class="btn sm">Опубликовать</button><button class="btn sm danger">Отклонить</button></div></div>
      <div class="card mod-card"><div class="mod-head"><span class="mod-thumb">🌳</span><div class="grow"><div class="row between"><div class="mod-title">Parkwiese am See</div><span class="badge warn">На проверке</span></div><div class="mod-sub">Бесплатная уличная · Беговые дорожки, Воркаут</div></div></div><div class="btns two" style="margin-top:9px"><button class="btn sm">Опубликовать</button><button class="btn sm danger">Отклонить</button></div></div>
      <div class="section-head"><h2>Очные проверки</h2><span class="small muted">2 назначено</span></div>
      <div class="card"><div class="row between"><b>Тренер #7 · Oleg Petrov</b><span class="badge">Назначен</span></div><div class="small muted">Курьер: M. Berger · сегодня</div><div class="btns two" style="margin-top:9px"><button class="btn sm ghost">Проверка пройдена</button><button class="btn sm danger">Не пройдена</button></div></div>
    </div>
    <div class="right-col">
      <div class="card"><div class="small muted" style="margin-bottom:7px">Очередь модерации</div><div class="row between" style="padding:5px 0"><span>Площадки</span><span class="badge warn">2</span></div><div class="row between" style="padding:5px 0"><span>Тренеры</span><span class="badge warn">1</span></div><div class="row between" style="padding:5px 0"><span>Похожие дубли</span><span class="badge">1</span></div><div class="row between" style="padding:5px 0"><span>Жалобы на отзывы</span><span class="badge">2</span></div></div>
      <div class="card"><div class="small muted">Служебное</div><div class="bio-text" style="font-size:13px;margin:6px 0 9px">Проверяет просроченные заявки, помечает прошедшие занятия и доставляет уведомления.</div><button class="btn sm ghost" style="width:100%">Запустить обслуживание</button></div>
    </div>
  </div>
</div>`, { nav: null });

// ---------- gallery ----------
let state = { device: 'mobile', theme: 'light', screen: 'athlete-home' };
const stage = document.getElementById('stage');
const titleEl = document.getElementById('screenTitle');
const noteEl = document.getElementById('screenNote');
const metaEl = document.getElementById('frameMeta');
const listEl = document.getElementById('screenList');

function renderList() {
  const groups = [...new Set(screens.map((s) => s.group))];
  listEl.innerHTML = groups.map((g) => `<div class="group">${g}</div>${screens.filter((s) => s.group === g).map((s) => {
    const n = String(screens.indexOf(s) + 1).padStart(2, '0');
    return `<button data-screen="${s.id}" class="${s.id === state.screen ? 'on' : ''}"><span class="num">${n}</span>${s.title}</button>`;
  }).join('')}`).join('');
  listEl.querySelectorAll('[data-screen]').forEach((b) => b.onclick = () => { state.screen = b.dataset.screen; render(); });
}

function render() {
  const s = screens.find((x) => x.id === state.screen) || screens[0];
  titleEl.textContent = s.title;
  noteEl.textContent = s.note;
  metaEl.textContent = `${state.device === 'mobile' ? '390 × 844' : '1440 × 900'} · ${state.theme === 'light' ? 'светлая' : 'тёмная'}`;
  const content = s.render(state.device);
  const frame = `<div class="frame ${state.device} ${state.theme === 'dark' ? 'theme-dark' : ''}">
    <div class="viewport">${s.nav ? sideNav(s.nav) : ''}<div class="screen ${s.fullbleed ? 'fullbleed' : ''} ${s.nav ? '' : 'nonav'}">${content}</div></div>
    ${s.nav ? bottomNav(s.nav) : ''}
  </div>`;
  stage.innerHTML = frame;
  stage.querySelectorAll('[data-mock-screen]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); state.screen = el.dataset.mockScreen; render(); }));
  stage.querySelectorAll('[data-mock-go]').forEach((el) => el.addEventListener('click', () => {
    const map = { home: 'athlete-home', search: 'search-trainers', chats: 'chats', schedule: 'schedule', profile: 'profile' };
    state.screen = map[el.dataset.mockGo] || 'athlete-home'; render();
  }));
  document.querySelectorAll('#screenList [data-screen]').forEach((b) => b.classList.toggle('on', b.dataset.screen === state.screen));
  document.querySelectorAll('#deviceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.device === state.device));
  document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === state.theme));
}

document.querySelectorAll('#deviceSeg button').forEach((b) => b.onclick = () => { state.device = b.dataset.device; render(); });
document.querySelectorAll('#themeSeg button').forEach((b) => b.onclick = () => { state.theme = b.dataset.theme; render(); });
renderList();
render();
