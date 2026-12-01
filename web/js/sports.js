// Каталог видов спорта: [ключ, ru, en, de]. Порядок: самые частые сверху, остальные по группам.
export const SPORT_LIST = [
  ['tennis', 'Теннис', 'Tennis', 'Tennis'], ['padel', 'Падел', 'Padel', 'Padel'], ['running', 'Бег', 'Running', 'Laufen'], ['yoga', 'Йога', 'Yoga', 'Yoga'],
  ['fitness', 'Фитнес', 'Fitness', 'Fitness'], ['swimming', 'Плавание', 'Swimming', 'Schwimmen'], ['football', 'Футбол', 'Football', 'Fußball'],
  ['basketball', 'Баскетбол', 'Basketball', 'Basketball'], ['boxing', 'Бокс', 'Boxing', 'Boxen'], ['crossfit', 'Кроссфит', 'CrossFit', 'CrossFit'],
  // ракеточные
  ['table_tennis', 'Настольный теннис', 'Table tennis', 'Tischtennis'], ['badminton', 'Бадминтон', 'Badminton', 'Badminton'], ['squash', 'Сквош', 'Squash', 'Squash'],
  // лёгкая атлетика, циклические
  ['athletics', 'Лёгкая атлетика', 'Athletics', 'Leichtathletik'], ['walking', 'Ходьба', 'Walking', 'Gehen'], ['nordic_walking', 'Скандинавская ходьба', 'Nordic walking', 'Nordic Walking'],
  ['hiking', 'Хайкинг, походы', 'Hiking', 'Wandern'], ['cycling', 'Велоспорт', 'Cycling', 'Radfahren'], ['triathlon', 'Триатлон', 'Triathlon', 'Triathlon'], ['parkour', 'Паркур', 'Parkour', 'Parkour'],
  // вода
  ['diving', 'Дайвинг', 'Diving', 'Tauchen'], ['water_polo', 'Водное поло', 'Water polo', 'Wasserball'], ['aqua_aerobics', 'Аквааэробика', 'Aqua aerobics', 'Aquafitness'],
  ['rowing', 'Гребля', 'Rowing', 'Rudern'], ['kayak', 'Байдарки и каноэ', 'Kayak & canoe', 'Kajak & Kanu'], ['sailing', 'Парусный спорт', 'Sailing', 'Segeln'],
  ['surfing', 'Сёрфинг', 'Surfing', 'Surfen'], ['sup', 'САП-серфинг', 'Stand-up paddling', 'Stand-up-Paddling'],
  // командные
  ['futsal', 'Мини-футбол', 'Futsal', 'Futsal'], ['volleyball', 'Волейбол', 'Volleyball', 'Volleyball'], ['beach_volleyball', 'Пляжный волейбол', 'Beach volleyball', 'Beachvolleyball'],
  ['handball', 'Гандбол', 'Handball', 'Handball'], ['rugby', 'Регби', 'Rugby', 'Rugby'], ['hockey', 'Хоккей на траве', 'Field hockey', 'Feldhockey'], ['ice_hockey', 'Хоккей', 'Ice hockey', 'Eishockey'],
  ['baseball', 'Бейсбол', 'Baseball', 'Baseball'], ['cricket', 'Крикет', 'Cricket', 'Cricket'], ['ultimate', 'Алтимат фрисби', 'Ultimate frisbee', 'Ultimate Frisbee'],
  // единоборства
  ['kickboxing', 'Кикбоксинг', 'Kickboxing', 'Kickboxen'], ['muay_thai', 'Муай-тай', 'Muay Thai', 'Muay Thai'], ['mma', 'ММА', 'MMA', 'MMA'], ['wrestling', 'Борьба', 'Wrestling', 'Ringen'],
  ['judo', 'Дзюдо', 'Judo', 'Judo'], ['bjj', 'Бразильское джиу-джитсу', 'Brazilian jiu-jitsu', 'Brazilian Jiu-Jitsu'], ['karate', 'Карате', 'Karate', 'Karate'], ['taekwondo', 'Тхэквондо', 'Taekwondo', 'Taekwondo'],
  ['sambo', 'Самбо', 'Sambo', 'Sambo'], ['aikido', 'Айкидо', 'Aikido', 'Aikido'], ['fencing', 'Фехтование', 'Fencing', 'Fechten'],
  // силовые и зал
  ['bodybuilding', 'Бодибилдинг', 'Bodybuilding', 'Bodybuilding'], ['powerlifting', 'Пауэрлифтинг', 'Powerlifting', 'Kraftdreikampf'], ['weightlifting', 'Тяжёлая атлетика', 'Weightlifting', 'Gewichtheben'],
  ['kettlebell', 'Гиревой спорт', 'Kettlebell', 'Kettlebell'], ['calisthenics', 'Калистеника, воркаут', 'Calisthenics', 'Calisthenics'], ['functional', 'Функциональный тренинг', 'Functional training', 'Funktionelles Training'],
  ['hiit', 'Интервальные тренировки (HIIT)', 'HIIT', 'HIIT'], ['trx', 'TRX', 'TRX', 'TRX'], ['spinning', 'Сайклинг', 'Indoor cycling', 'Indoor Cycling'],
  // мягкие и танцевальные
  ['pilates', 'Пилатес', 'Pilates', 'Pilates'], ['stretching', 'Растяжка', 'Stretching', 'Dehnen'], ['aerobics', 'Аэробика', 'Aerobics', 'Aerobic'], ['zumba', 'Зумба', 'Zumba', 'Zumba'],
  ['dance', 'Танцы', 'Dance', 'Tanzen'], ['gymnastics', 'Гимнастика', 'Gymnastics', 'Turnen'], ['acrobatics', 'Акробатика', 'Acrobatics', 'Akrobatik'], ['pole_dance', 'Пилон', 'Pole dance', 'Pole Dance'],
  ['meditation', 'Медитация, дыхание', 'Meditation & breathing', 'Meditation & Atmung'], ['rehab', 'ЛФК, реабилитация', 'Rehab & physio', 'Reha & Physio'],
  // зима и экстрим
  ['skiing', 'Горные лыжи', 'Skiing', 'Skifahren'], ['xc_skiing', 'Беговые лыжи', 'Cross-country skiing', 'Langlauf'], ['snowboarding', 'Сноуборд', 'Snowboarding', 'Snowboarden'],
  ['ice_skating', 'Катание на коньках', 'Ice skating', 'Eislaufen'], ['figure_skating', 'Фигурное катание', 'Figure skating', 'Eiskunstlauf'], ['roller', 'Ролики', 'Roller skating', 'Inlineskaten'],
  ['skateboarding', 'Скейтбординг', 'Skateboarding', 'Skateboarden'], ['climbing', 'Скалолазание', 'Climbing', 'Klettern'], ['bouldering', 'Боулдеринг', 'Bouldering', 'Bouldern'],
  // точность и прочее
  ['golf', 'Гольф', 'Golf', 'Golf'], ['archery', 'Стрельба из лука', 'Archery', 'Bogenschießen'], ['shooting', 'Стрелковый спорт', 'Shooting', 'Schießsport'],
  ['bowling', 'Боулинг', 'Bowling', 'Bowling'], ['billiards', 'Бильярд', 'Billiards', 'Billard'], ['horse_riding', 'Конный спорт', 'Horse riding', 'Reiten'],
];
export const SPORT_KEYS = SPORT_LIST.map((s) => s[0]);
// Для словаря переводов: { sport_tennis: [ru, en, de], ... }
export const SPORT_K = Object.fromEntries(SPORT_LIST.map(([k, ru, en, de]) => ['sport_' + k, [ru, en, de]]));
