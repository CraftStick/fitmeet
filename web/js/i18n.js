// Переводы: ключ -> [ru, en, de]. Тексты уведомлений лежат в notif_texts.js (из backend).
export const LOCALES = ['ru', 'en', 'de'];
let cur = LOCALES.includes(localStorage.getItem('fm_locale')) ? localStorage.getItem('fm_locale') : (LOCALES.find((l) => (navigator.language || '').startsWith(l)) || 'ru');

export const locale = () => cur;
export function setLocale(l) {
  if (!LOCALES.includes(l)) return;
  cur = l;
  localStorage.setItem('fm_locale', l);
  document.documentElement.lang = l;
}
export function t(key) {
  const v = K[key];
  if (!v) return key;
  return v[LOCALES.indexOf(cur)] || v[0];
}

const K = {
  // навигация
  nav_search: ['Поиск', 'Search', 'Suche'], nav_requests: ['Заявки', 'Requests', 'Anfragen'], nav_chats: ['Чаты', 'Chats', 'Chats'], nav_schedule: ['Расписание', 'Schedule', 'Kalender'],
  nav_notifications: ['События', 'Alerts', 'Hinweise'], nav_profile: ['Профиль', 'Profile', 'Profil'],
  // общее
  back: ['Назад', 'Back', 'Zurück'], error: ['Что-то пошло не так', 'Something went wrong', 'Etwas ist schiefgelaufen'], retry: ['Повторить', 'Retry', 'Erneut versuchen'],
  save: ['Сохранить', 'Save', 'Speichern'], saved: ['Сохранено', 'Saved', 'Gespeichert'], saved_moderation: ['Сохранено. Появится в поиске после проверки модератором', 'Saved. It will appear in search after moderator review', 'Gespeichert. Erscheint nach der Prüfung durch einen Moderator in der Suche'],
  continue: ['Продолжить', 'Continue', 'Weiter'], details: ['Подробнее', 'Details', 'Details'], free: ['Бесплатно', 'Free', 'Kostenlos'], hour: ['час', 'hour', 'Std.'], min: ['мин', 'min', 'Min.'], km: ['км', 'km', 'km'],
  years: ['лет', 'years', 'Jahre'], name: ['Имя', 'Name', 'Name'], status: ['Статус', 'Status', 'Status'], reason: ['Причина', 'Reason', 'Grund'], comment: ['Комментарий', 'Comment', 'Kommentar'],
  language: ['Язык интерфейса', 'Interface language', 'Sprache der Oberfläche'], choose: ['Выбрать', 'Choose', 'Wählen'], settings: ['Настройки', 'Settings', 'Einstellungen'], logout: ['Выйти', 'Log out', 'Abmelden'], not_found: ['Не найдено', 'Not found', 'Nicht gefunden'],
  detect_auto: ['Определить автоматически', 'Detect automatically', 'Automatisch ermitteln'], address_search_ph: ['Введите адрес или город', 'Enter an address or city', 'Adresse oder Stadt eingeben'],
  address_not_found: ['Адрес не найден. Уточните название', 'Address not found. Try being more specific', 'Adresse nicht gefunden. Bitte genauer angeben'], address_required: ['Укажите адрес', 'Enter an address', 'Adresse angeben'],
  geo_failed: ['Не удалось найти адрес. Попробуйте позже', 'Could not look up the address. Try again later', 'Adresse konnte nicht gesucht werden. Später erneut versuchen'], change: ['Изменить', 'Change', 'Ändern'],
  loc_unnamed: ['Укажите, где искать', 'Set where to search', 'Suchort festlegen'],
  where_search: ['Где искать', 'Search around', 'Suchen in der Nähe von'], where_train: ['Район работы (адрес)', 'Your area (address)', 'Ihr Einsatzgebiet (Adresse)'], apply: ['Готово', 'Done', 'Fertig'],
  st_typing: ['печатает…', 'typing…', 'schreibt…'], st_online: ['в сети', 'online', 'online'], st_offline: ['не в сети', 'offline', 'offline'], st_seen: ['был(а) в сети', 'last seen', 'zuletzt online'],
  st_today: ['сегодня', 'today', 'heute'], st_yesterday: ['вчера', 'yesterday', 'gestern'], st_at: ['в', 'at', 'um'],
  ng_requests: ['Заявки и ответы по ним', 'Requests and replies', 'Anfragen und Antworten'], ng_sessions: ['Занятия: подтверждение, отмена, итог', 'Sessions: confirmed, cancelled, done', 'Termine: bestätigt, abgesagt, erledigt'], ng_chat: ['Сообщения в чате', 'Chat messages', 'Chat-Nachrichten'], ng_account: ['Проверка профиля и площадок', 'Profile and venue review', 'Prüfung von Profil und Anlagen'],
  which_msgs: ['Какие сообщения', 'Which messages', 'Welche Nachrichten'],
  chat_pin: ['Закрепить', 'Pin', 'Anheften'], chat_unpin: ['Открепить', 'Unpin', 'Lösen'], chat_delete: ['Удалить чат', 'Delete chat', 'Chat löschen'],
  del_for_me: ['Удалить у меня', 'Delete for me', 'Für mich löschen'], del_for_all: ['Удалить у всех', 'Delete for everyone', 'Für alle löschen'], del_chat_both: ['Удалить у меня и у {name}', 'Delete for me and {name}', 'Für mich und {name} löschen'],
  del_chat_title: ['Удалить чат с {name}?', 'Delete chat with {name}?', 'Chat mit {name} löschen?'], msg_deleted: ['Сообщение удалено', 'Message deleted', 'Nachricht gelöscht'], msg_actions: ['Действия с сообщением', 'Message actions', 'Nachrichtenaktionen'], chat_actions: ['Действия с чатом', 'Chat actions', 'Chataktionen'],
  cancel: ['Отмена', 'Cancel', 'Abbrechen'],
  cal_prev: ['Предыдущий месяц', 'Previous month', 'Vorheriger Monat'], cal_next: ['Следующий месяц', 'Next month', 'Nächster Monat'], cal_today: ['Сегодня', 'Today', 'Heute'], cal_no_day: ['В этот день занятий нет', 'No sessions on this day', 'An diesem Tag keine Termine'],
  sc_time: ['Время', 'Time', 'Zeit'], sc_trainer: ['Тренер', 'Trainer', 'Trainer'], sc_athlete: ['Спортсмен', 'Athlete', 'Sportler'], sc_venue: ['Площадка', 'Venue', 'Anlage'],
  no_matter: ['Не важно', 'Doesn\'t matter', 'Egal'],
  exp_lt3: ['Менее 3 мес', 'Under 3 months', 'Unter 3 Monaten'], exp_3_6: ['3–6 мес', '3–6 months', '3–6 Monate'], exp_6_12: ['Менее года', 'Under 1 year', 'Unter 1 Jahr'], exp_ph: ['Опыт: выберите или введите годы', 'Pick or type years', 'Wählen oder Jahre eingeben'], exp_max: ['Введите годы', 'Type years', 'Jahre eingeben'], exp_gt10: ['Более 10 лет', 'Over 10 years', 'Über 10 Jahre'],
  sport_type_ph: ['Начните вводить вид спорта', 'Start typing a sport', 'Sportart eintippen'], sport_none: ['Такого вида нет в списке', 'Not in the list', 'Nicht in der Liste'], push_sub: ['Уведомления на этом устройстве', 'Notifications on this device', 'Benachrichtigungen auf diesem Gerät'], email_sub: ['Письма о заявках и занятиях', 'Emails about requests and sessions', 'E-Mails zu Anfragen und Terminen'],
  notif_on: ['Включено', 'Turned on', 'Eingeschaltet'], notif_off: ['Выключено', 'Turned off', 'Ausgeschaltet'],
  osm_loading: ['Подгружаем залы и площадки из OpenStreetMap…', 'Loading gyms and venues from OpenStreetMap…', 'Lade Studios und Anlagen von OpenStreetMap …'], osm_failed: ['Не удалось загрузить площадки из OpenStreetMap. Показываем то, что есть', 'Could not load venues from OpenStreetMap. Showing what we have', 'Anlagen von OpenStreetMap konnten nicht geladen werden. Zeige vorhandene'],
  osm_credit: ['Данные площадки:', 'Venue data:', 'Daten der Anlage:'], show_more: ['Показать ещё', 'Show more', 'Mehr anzeigen'],
  unclaimed: ['Не подтверждена', 'Unverified', 'Nicht bestätigt'], price_unknown: ['Цена уточняется', 'Price on request', 'Preis auf Anfrage'],
  unclaimed_title: ['Площадка пока без владельца', 'This venue has no owner yet', 'Diese Anlage hat noch keinen Betreiber'], unclaimed_text: ['Мы взяли её из OpenStreetMap. Записаться сюда пока нельзя, пока владелец не подтвердит площадку. Можно записаться к тренеру без площадки.', 'We took it from OpenStreetMap. You can’t book it until the owner confirms the venue. You can still book a trainer without a venue.', 'Wir haben sie von OpenStreetMap übernommen. Buchen ist erst möglich, wenn der Betreiber die Anlage bestätigt. Sie können einen Trainer auch ohne Anlage buchen.'],
  claim_btn: ['Это моя площадка', 'This is my venue', 'Das ist meine Anlage'], claim_note: ['Как с вами связаться и чем подтвердить', 'How to reach you and how you can prove it', 'Wie wir Sie erreichen und wie Sie es belegen'], claim_note_ph: ['Должность, сайт, телефон', 'Role, website, phone', 'Position, Website, Telefon'], claim_send: ['Отправить на проверку', 'Submit for review', 'Zur Prüfung senden'],
  claim_sent: ['Заявка отправлена модератору', 'Request sent to a moderator', 'Anfrage an einen Moderator gesendet'], claim_pending: ['Заявка на проверке', 'Claim under review', 'Anfrage in Prüfung'], claim_rejected: ['Заявку отклонили', 'Your claim was rejected', 'Ihre Anfrage wurde abgelehnt'],
  q_claims: ['Владельцы', 'Owners', 'Betreiber'], claim_approve: ['Подтвердить владельца', 'Confirm owner', 'Betreiber bestätigen'],
  legend_ok: ['можно записаться', 'bookable', 'buchbar'], legend_osm: ['из OpenStreetMap, без владельца', 'from OpenStreetMap, no owner', 'von OpenStreetMap, ohne Betreiber'],
  where_you_train: ['Место занятий', 'Where you train', 'Trainingsort'], whom_label: ['С кем занимаетесь', 'Who you train', 'Mit wem Sie trainieren'], levels_label: ['Уровень клиентов', 'Client level', 'Niveau der Kunden'],
  cg_any: ['Со всеми', 'Everyone', 'Mit allen'], cg_female: ['Только с женщинами', 'Women only', 'Nur mit Frauen'], cg_male: ['Только с мужчинами', 'Men only', 'Nur mit Männern'],
  lv_beginner: ['С нуля', 'Beginners', 'Anfänger'], lv_intermediate: ['Продолжающие', 'Intermediate', 'Fortgeschrittene'], lv_advanced: ['Опытные', 'Advanced', 'Profis'], any_level: ['Любой уровень', 'Any level', 'Jedes Niveau'],
  gender_label: ['Ваш пол', 'Your gender', 'Ihr Geschlecht'], level_label: ['Ваш уровень', 'Your level', 'Ihr Niveau'], g_none: ['Не указывать', 'Prefer not to say', 'Keine Angabe'], g_female: ['Женский', 'Female', 'Weiblich'], g_male: ['Мужской', 'Male', 'Männlich'],
  prefs_hint: ['Нужны, если тренер занимается только с определённым полом или уровнем. Другим пользователям не показываются.', 'Needed if a trainer only works with a certain gender or level. Not shown to other users.', 'Nötig, wenn ein Trainer nur mit bestimmtem Geschlecht oder Niveau arbeitet. Wird anderen nicht angezeigt.'],
  trainer_rules: ['Условия тренера', 'Trainer’s terms', 'Bedingungen des Trainers'], trains_at: ['Где занимается', 'Trains', 'Trainiert'], trains_whom: ['С кем', 'Works with', 'Arbeitet mit'], write_trainer: ['Написать тренеру', 'Message the trainer', 'Trainer schreiben'],
  chats_title: ['Чаты', 'Chats', 'Chats'], no_chats: ['Чатов пока нет', 'No chats yet', 'Noch keine Chats'], no_chats_hint: ['Напишите тренеру из его карточки', 'Message a trainer from their profile', 'Schreiben Sie einem Trainer über sein Profil'],
  chat_ph: ['Сообщение', 'Message', 'Nachricht'], chat_empty: ['Напишите первое сообщение. Здесь можно уточнить время, место и уровень.', 'Write the first message. You can ask about time, place and level.', 'Schreiben Sie die erste Nachricht. Fragen Sie nach Zeit, Ort und Niveau.'], send: ['Отправить', 'Send', 'Senden'],
  chat_with: ['Написать', 'Message', 'Schreiben'],
  demo_banner: ['ДЕМО: цены и подтверждение площадок условные', 'DEMO: prices and venue confirmations are illustrative', 'DEMO: Preise und Bestätigungen der Anlagen sind beispielhaft'],
  today: ['Сегодня', 'Today', 'Heute'], yesterday: ['Вчера', 'Yesterday', 'Gestern'], notif_generic: ['Уведомление', 'Notification', 'Benachrichtigung'],
  chat_new_from: ['Новое сообщение в чате', 'New chat message', 'Neue Chatnachricht'], no_notifications_hint: ['Здесь появятся ответы тренеров, подтверждения и сообщения', 'Replies, confirmations and messages will show up here', 'Hier erscheinen Antworten, Bestätigungen und Nachrichten'],
  filters: ['Фильтры', 'Filters', 'Filter'],
  any_place: ['Любое место', 'Anywhere', 'Überall'], indoor: ['В зале', 'Indoor', 'In der Halle'], outdoor: ['На улице', 'Outdoor', 'Draußen'],
  any_price: ['Любая цена', 'Any price', 'Jeder Preis'], free_only: ['Бесплатные', 'Free', 'Kostenlos'], paid_only: ['Платные', 'Paid', 'Kostenpflichtig'], is_indoor: ['Площадка в помещении', 'Venue is indoors', 'Anlage ist in der Halle'],
  // вход
  tagline: ['Тренер и площадка в одном приложении', 'Trainer and venue in one app', 'Trainer und Sportstätte in einer App'],
  phone: ['Телефон', 'Phone', 'Telefon'], phone_hint: ['Международный формат, например +491512345678', 'International format, e.g. +491512345678', 'Internationales Format, z. B. +491512345678'],
  get_code: ['Получить код', 'Get code', 'Code anfordern'], code: ['Код из SMS', 'SMS code', 'SMS-Code'], code_sent: ['Код отправлен на {p}', 'Code sent to {p}', 'Code gesendet an {p}'],
  dev_code: ['Тестовый код', 'Test code', 'Testcode'], sign_in: ['Войти', 'Sign in', 'Anmelden'], change_phone: ['Другой номер', 'Change number', 'Andere Nummer'],
  welcome: ['Добро пожаловать', 'Welcome', 'Willkommen'], welcome_text: ['Как к вам обращаться? Имя увидят тренеры и площадки.', 'What should we call you? Trainers and venues will see it.', 'Wie sollen wir Sie nennen? Trainer und Anlagen sehen den Namen.'],
  name_ph: ['Например, Иван Крафт', 'e.g. Alex Smith', 'z. B. Max Mustermann'], name_required: ['Введите имя', 'Enter your name', 'Name eingeben'],
  // поиск
  search_title: ['Найти занятие', 'Find a session', 'Training finden'], trainers: ['Тренеры', 'Trainers', 'Trainer'], venues: ['Площадки', 'Venues', 'Anlagen'], map: ['Карта', 'Map', 'Karte'],
  all_sports: ['Все виды спорта', 'All sports', 'Alle Sportarten'], only_verified: ['Только «Проверен лично»', 'Only “Verified in person”', 'Nur „Persönlich geprüft“'], only_free: ['Только бесплатные', 'Free only', 'Nur kostenlose'],
  locate: ['Определить', 'Locate me', 'Orten'], located: ['Местоположение обновлено', 'Location updated', 'Standort aktualisiert'], loc_denied: ['Нет доступа к геолокации', 'Location access denied', 'Kein Zugriff auf den Standort'],
  no_trainers: ['Тренеров не найдено', 'No trainers found', 'Keine Trainer gefunden'], no_venues: ['Площадок не найдено', 'No venues found', 'Keine Anlagen gefunden'], no_results_hint: ['Увеличьте радиус или смените вид спорта', 'Try a bigger radius or another sport', 'Größeren Radius oder andere Sportart wählen'],
  add_street: ['Добавить уличную площадку', 'Add an outdoor spot', 'Outdoor-Platz hinzufügen'], map_unavailable: ['Карта недоступна без интернета', 'The map needs an internet connection', 'Die Karte benötigt eine Internetverbindung'], you_are_here: ['Вы здесь', 'You are here', 'Sie sind hier'],
  verified: ['Проверен лично', 'Verified in person', 'Persönlich geprüft'],
  // карточки
  own_km: ['Свой', 'Custom', 'Eigene'], search_radius: ['Расстояние', 'Distance', 'Entfernung'], experience: ['Опыт', 'Experience', 'Erfahrung'], radius: ['Выезд', 'Travel radius', 'Einsatzradius'], availability: ['Свободное время', 'Availability', 'Verfügbarkeit'], no_slots: ['Расписание не указано', 'No schedule set', 'Kein Zeitplan hinterlegt'],
  slots_note: ['Время указано по часовому поясу площадки', 'Times are in the venue’s time zone', 'Zeiten in der Zeitzone der Anlage'], reviews: ['Отзывы', 'Reviews', 'Bewertungen'], no_reviews: ['Пока нет отзывов', 'No reviews yet', 'Noch keine Bewertungen'],
  book: ['Записаться', 'Book', 'Buchen'], address: ['Адрес', 'Address', 'Adresse'], hours: ['Часы работы', 'Opening hours', 'Öffnungszeiten'], sports: ['Виды спорта', 'Sports', 'Sportarten'], find_trainer_here: ['Найти тренера', 'Find a trainer', 'Trainer finden'],
  // заявка
  booking: ['Запись на занятие', 'Book a session', 'Training buchen'], sport: ['Вид спорта', 'Sport', 'Sportart'], venue: ['Площадка', 'Venue', 'Anlage'], no_venue: ['Без площадки, договоримся', 'No venue, we’ll agree later', 'Ohne Anlage, wir einigen uns'],
  datetime: ['Дата и время', 'Date and time', 'Datum und Uhrzeit'], duration: ['Длительность', 'Duration', 'Dauer'], repeat: ['Повтор', 'Repeat', 'Wiederholung'], once: ['Разово', 'Once', 'Einmalig'], weekly: ['Каждую неделю', 'Weekly', 'Wöchentlich'], weeks_n: ['нед.', 'wks', 'Wo.'],
  pick_time: ['Выберите дату и время', 'Pick a date and time', 'Datum und Uhrzeit wählen'], send_request: ['Отправить заявку', 'Send request', 'Anfrage senden'], request_sent: ['Заявка отправлена', 'Request sent', 'Anfrage gesendet'],
  flow_hint: ['Сначала ответит тренер, потом площадка, затем вы подтверждаете. Без ответа за 24 часа заявка закроется.', 'The trainer replies first, then the venue, then you confirm. With no reply in 24 hours the request closes.', 'Zuerst antwortet der Trainer, dann die Anlage, dann bestätigen Sie. Ohne Antwort schließt die Anfrage nach 24 Stunden.'],
  // заявки
  requests_title: ['Заявки', 'Requests', 'Anfragen'], as_athlete: ['Спортсмен', 'Athlete', 'Sportler'], as_trainer: ['Тренер', 'Trainer', 'Trainer'], as_venue: ['Площадка', 'Venue', 'Anlage'],
  waiting_you: ['Ждут вашего ответа: {n}', 'Waiting for your reply: {n}', 'Warten auf Ihre Antwort: {n}'], your_turn: ['Ваш ход', 'Your turn', 'Sie sind dran'],
  no_requests: ['Заявок пока нет', 'No requests yet', 'Noch keine Anfragen'], no_requests_hint: ['Найдите тренера и отправьте первую заявку', 'Find a trainer and send your first request', 'Finden Sie einen Trainer und senden Sie die erste Anfrage'],
  when: ['Когда', 'When', 'Wann'], price: ['Цена', 'Price', 'Preis'], approvals: ['Согласования', 'Approvals', 'Zustimmungen'], dates: ['Даты', 'Dates', 'Termine'],
  agree: ['Согласен', 'Agree', 'Zusagen'], decline: ['Отклонить', 'Decline', 'Ablehnen'], venue_agree: ['Корт свободен, подтверждаю', 'Venue is free, confirm', 'Anlage frei, bestätigen'],
  accept_counter: ['Принять другое время', 'Accept new time', 'Neue Zeit annehmen'], confirm_final: ['Подтвердить занятие', 'Confirm session', 'Einheit bestätigen'], counter_offer: ['Предложено другое время', 'A different time was proposed', 'Andere Zeit vorgeschlagen'],
  counter_title: ['Предложить другое время', 'Propose another time', 'Andere Zeit vorschlagen'], new_time: ['Новое время', 'New time', 'Neue Zeit'], send_counter: ['Отправить предложение', 'Send proposal', 'Vorschlag senden'], comment_ph: ['Необязательно', 'Optional', 'Optional'],
  cancel_request: ['Отменить заявку', 'Cancel request', 'Anfrage stornieren'], cancel_confirm: ['Отменить заявку? Будущие занятия серии отменятся.', 'Cancel the request? Future sessions of the series will be cancelled.', 'Anfrage stornieren? Künftige Termine der Serie entfallen.'],
  cancel_date: ['Отменить', 'Cancel', 'Absagen'], cancel_date_confirm: ['Отменить только это занятие?', 'Cancel only this session?', 'Nur diesen Termin absagen?'],
  late_cancel_confirm: ['До занятия меньше 24 часов, отмена будет отмечена как поздняя. Отменить?', 'Less than 24 hours left, so this will be marked as a late cancellation. Cancel?', 'Weniger als 24 Stunden, die Absage wird als spät markiert. Absagen?'],
  late: ['поздно', 'late', 'spät'], cancelled_toast: ['Отменено', 'Cancelled', 'Storniert'], done_toast: ['Готово', 'Done', 'Erledigt'],
  payment_stub: ['Оплата в этой версии показывается как пример и не списывается.', 'Payment is only shown as an example in this version and is not charged.', 'Die Zahlung wird in dieser Version nur beispielhaft angezeigt und nicht abgebucht.'],
  d_pending: ['ждём', 'pending', 'offen'], d_agreed: ['согласен', 'agreed', 'zugesagt'], d_declined: ['отказ', 'declined', 'abgelehnt'], d_countered: ['другое время', 'other time', 'andere Zeit'],
  st_sent: ['Отправлена', 'Sent', 'Gesendet'], st_trainer_agreed: ['Тренер согласен', 'Trainer agreed', 'Trainer zugesagt'], st_venue_agreed: ['Площадка согласна', 'Venue agreed', 'Anlage zugesagt'], st_confirmed: ['Подтверждено', 'Confirmed', 'Bestätigt'],
  st_counter: ['Другое время', 'New time proposed', 'Andere Zeit'], st_declined: ['Отклонена', 'Declined', 'Abgelehnt'], st_cancelled: ['Отменена', 'Cancelled', 'Storniert'], st_expired: ['Просрочена', 'Expired', 'Abgelaufen'], st_done: ['Проведено', 'Completed', 'Abgeschlossen'],
  st_published: ['Опубликовано', 'Published', 'Veröffentlicht'], st_pending: ['На проверке', 'In review', 'In Prüfung'], st_rejected: ['Отклонено', 'Rejected', 'Abgelehnt'],
  // расписание, уведомления, отзыв
  schedule_title: ['Расписание', 'Schedule', 'Kalender'], no_sessions: ['Занятий пока нет', 'No sessions yet', 'Noch keine Termine'], no_sessions_hint: ['Подтверждённые занятия появятся здесь', 'Confirmed sessions will show up here', 'Bestätigte Termine erscheinen hier'], leave_review: ['Оставить отзыв', 'Leave a review', 'Bewerten'],
  notifications_title: ['Уведомления', 'Notifications', 'Hinweise'], mark_read: ['Прочитано', 'Mark read', 'Gelesen'], no_notifications: ['Пока ничего нового', 'Nothing new yet', 'Noch nichts Neues'],
  review_title: ['Как прошло занятие?', 'How was the session?', 'Wie war die Einheit?'], review_ph: ['Что понравилось, что можно улучшить', 'What went well, what could be better', 'Was lief gut, was könnte besser sein'], send_review: ['Отправить отзыв', 'Send review', 'Bewertung senden'],
  review_thanks: ['Спасибо! Отзыв появится после проверки', 'Thanks! Your review will appear after moderation', 'Danke! Die Bewertung erscheint nach der Prüfung'], review_moderated: ['Отзывы проходят проверку модератором', 'Reviews are checked by a moderator', 'Bewertungen werden von einem Moderator geprüft'],
  tag_punctual: ['Пунктуальный', 'Punctual', 'Pünktlich'], tag_professional: ['Профессионал', 'Professional', 'Professionell'], tag_friendly: ['Доброжелательный', 'Friendly', 'Freundlich'], tag_clean: ['Чисто', 'Clean', 'Sauber'], tag_convenient: ['Удобно добираться', 'Easy to reach', 'Gut erreichbar'],
  // профиль
  profile_title: ['Профиль', 'Profile', 'Profil'], notif_channels: ['Куда присылать уведомления', 'Notification channels', 'Benachrichtigungskanäle'], ch_push: ['Push-уведомления', 'Push notifications', 'Push-Benachrichtigungen'], ch_email: ['E-mail', 'E-mail', 'E-Mail'],
  email_needed: ['Сначала введите e-mail выше', 'Enter your e-mail above first', 'Bitte zuerst oben die E-Mail eingeben'], enable_push: ['Включить push на этом устройстве', 'Enable push on this device', 'Push auf diesem Gerät aktivieren'],
  push_unsupported: ['Браузер не поддерживает push. На iPhone добавьте приложение на экран «Домой»', 'This browser does not support push. On iPhone add the app to the Home Screen first', 'Dieser Browser unterstützt kein Push. Auf dem iPhone zuerst zum Home-Bildschirm hinzufügen'],
  push_not_configured: ['На сервере не настроены push-ключи', 'Push keys are not configured on the server', 'Auf dem Server sind keine Push-Schlüssel konfiguriert'], push_denied: ['Разрешение на уведомления не выдано', 'Notification permission was not granted', 'Benachrichtigungen wurden nicht erlaubt'], push_on: ['Push включены', 'Push enabled', 'Push aktiviert'],
  trainer_cabinet: ['Кабинет тренера', 'Trainer account', 'Trainer-Konto'], trainer_on: ['Профиль создан', 'Profile created', 'Profil angelegt'], trainer_off: ['Станьте тренером на платформе', 'Become a trainer on the platform', 'Werden Sie Trainer auf der Plattform'],
  venue_cabinet: ['Кабинет площадки', 'Venue account', 'Anlagen-Konto'], venue_on: ['Площадки добавлены', 'Venues added', 'Anlagen hinzugefügt'], venue_off: ['Добавьте корт, зал или студию', 'Add a court, gym or studio', 'Platz, Halle oder Studio hinzufügen'],
  admin_title: ['Модерация', 'Moderation', 'Moderation'], admin_sub: ['Проверка людей, мест и отзывов', 'People, places and reviews', 'Personen, Orte und Bewertungen'],
  // тренер
  bio: ['О себе', 'About you', 'Über Sie'], bio_ph: ['Опыт, подход, кому подойдёт', 'Experience, approach, who it suits', 'Erfahrung, Ansatz, für wen geeignet'], price_hour: ['Цена за час', 'Price per hour', 'Preis pro Stunde'], currency_label: ['Валюта', 'Currency', 'Währung'], cur_EUR: ['Евро €', 'Euro €', 'Euro €'], cur_USD: ['Доллар $', 'US dollar $', 'US-Dollar $'], cur_RUB: ['Рубль ₽', 'Russian ruble ₽', 'Russischer Rubel ₽'], radius_km: ['Выезжаю до, км', 'I travel up to, km', 'Ich fahre bis zu, km'], up_to: ['до', 'up to', 'bis zu'],
  base_point: ['Базовая точка', 'Base point', 'Standort'], pick_sport: ['Выберите хотя бы один вид спорта', 'Pick at least one sport', 'Mindestens eine Sportart wählen'], trainer_intro: ['Заполните профиль. Он появится в поиске после проверки.', 'Fill in your profile. It appears in search after review.', 'Profil ausfüllen. Es erscheint nach der Prüfung in der Suche.'],
  verify_title: ['Значок «Проверен лично»', 'The “Verified in person” badge', 'Das Abzeichen „Persönlich geprüft“'], verify_text: ['К вам приедет курьер сервиса, проверит документы и выдаст значок. Такие тренеры выше в поиске.', 'A service courier will visit, check your documents and issue the badge. Verified trainers rank higher in search.', 'Ein Kurier des Dienstes besucht Sie, prüft die Dokumente und vergibt das Abzeichen. Geprüfte Trainer stehen weiter oben.'],
  save_slots: ['Сохранить расписание', 'Save schedule', 'Zeitplan speichern'],
  wd_0: ['Пн', 'Mon', 'Mo'], wd_1: ['Вт', 'Tue', 'Di'], wd_2: ['Ср', 'Wed', 'Mi'], wd_3: ['Чт', 'Thu', 'Do'], wd_4: ['Пт', 'Fri', 'Fr'], wd_5: ['Сб', 'Sat', 'Sa'], wd_6: ['Вс', 'Sun', 'So'],
  // площадки
  no_my_venues: ['Площадок пока нет', 'No venues yet', 'Noch keine Anlagen'], no_my_venues_hint: ['Добавьте первую, её проверит модератор', 'Add the first one, a moderator will review it', 'Fügen Sie die erste hinzu, ein Moderator prüft sie'], add_venue: ['Добавить площадку', 'Add a venue', 'Anlage hinzufügen'],
  venue_requests: ['Заявки на площадку', 'Venue requests', 'Anfragen für die Anlage'], open_requests: ['Открыть заявки', 'Open requests', 'Anfragen öffnen'], venue_name_ph: ['Название', 'Name', 'Name'], address_ph: ['Улица, город', 'Street, city', 'Straße, Stadt'],
  use_my_location: ['Моё местоположение', 'Use my location', 'Mein Standort'], submit_review: ['Отправить на проверку', 'Submit for review', 'Zur Prüfung einreichen'],
  street_intro: ['Знаете хорошее место для тренировок? Добавьте его, и после проверки оно появится на карте для всех.', 'Know a good place to train? Add it, and after review it shows up on the map for everyone.', 'Kennen Sie einen guten Trainingsplatz? Fügen Sie ihn hinzu, nach der Prüfung erscheint er für alle auf der Karte.'],
  street_hint: ['Бесплатная площадка без владельца: согласие площадки не требуется.', 'A free spot without an owner: no venue approval needed.', 'Kostenloser Platz ohne Betreiber: keine Zustimmung der Anlage nötig.'],
  venue_slots_note: ['Время по часовому поясу {tz}', 'Times in time zone {tz}', 'Zeiten in der Zeitzone {tz}'],
  vt_paid: ['Платная площадка', 'Paid venue', 'Kostenpflichtige Anlage'], vt_fitness_center: ['Фитнес-центр', 'Fitness center', 'Fitnessstudio'], vt_free_outdoor: ['Уличная, бесплатная', 'Outdoor, free', 'Outdoor, kostenlos'],
  // админка
  q_venues: ['Места', 'Places', 'Orte'], q_trainers: ['Люди', 'People', 'Personen'], q_reviews: ['Отзывы', 'Reviews', 'Bewertungen'], q_visits: ['Визиты', 'Visits', 'Besuche'], queue_empty: ['Очередь пуста', 'The queue is empty', 'Die Warteschlange ist leer'],
  publish: ['Опубликовать', 'Publish', 'Veröffentlichen'], reject: ['Отклонить', 'Reject', 'Ablehnen'], published: ['Опубликовано', 'Published', 'Veröffentlicht'], rejected: ['Отклонено', 'Rejected', 'Abgelehnt'],
  reason_ph: ['Причина отказа', 'Reason for rejection', 'Ablehnungsgrund'], reason_required: ['Укажите причину отказа', 'Enter a reason', 'Grund angeben'],
  reason_photo: ['Нет фото', 'No photo', 'Kein Foto'], reason_docs: ['Документы не подтверждены', 'Documents not confirmed', 'Dokumente nicht bestätigt'], reason_dup: ['Дубликат', 'Duplicate', 'Duplikat'], reason_wrong_place: ['Неверное место', 'Wrong location', 'Falscher Ort'], reason_rules: ['Нарушает правила', 'Breaks the rules', 'Verstößt gegen die Regeln'],
  courier_ph: ['Курьер-партнёр', 'Courier partner', 'Kurier-Partner'], assign_visit: ['Назначить визит', 'Assign visit', 'Besuch zuweisen'], visit_assigned: ['Визит назначен', 'Visit assigned', 'Besuch zugewiesen'], no_visits: ['Нет назначенных визитов', 'No visits assigned', 'Keine Besuche zugewiesen'],
  visit_pass: ['Проверка пройдена', 'Passed', 'Bestanden'], visit_fail: ['Не пройдена', 'Failed', 'Nicht bestanden'], visit_done: ['Значок выдан', 'Badge issued', 'Abzeichen vergeben'],
  run_maintenance: ['Запустить служебные задачи', 'Run maintenance jobs', 'Wartungsjobs starten'], maint_done: ['Просрочено заявок: {a}, проведено занятий: {b}', 'Expired requests: {a}, completed sessions: {b}', 'Abgelaufene Anfragen: {a}, abgeschlossene Einheiten: {b}'],
  // виды спорта
  sport_tennis: ['Теннис', 'Tennis', 'Tennis'], sport_padel: ['Падел', 'Padel', 'Padel'], sport_running: ['Бег', 'Running', 'Laufen'], sport_yoga: ['Йога', 'Yoga', 'Yoga'], sport_fitness: ['Фитнес', 'Fitness', 'Fitness'],
  sport_swimming: ['Плавание', 'Swimming', 'Schwimmen'], sport_football: ['Футбол', 'Football', 'Fußball'], sport_basketball: ['Баскетбол', 'Basketball', 'Basketball'], sport_boxing: ['Бокс', 'Boxing', 'Boxen'], sport_crossfit: ['Кроссфит', 'CrossFit', 'CrossFit'],
};
