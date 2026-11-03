/* ============================================================
   Контент лендинга (источник — art/Volley Time Landing.html).
   Тексты и демо-данные — рядом со страницей, типизированы.
   ============================================================ */
import type { IconName } from '@volley/design-system';
import { supportLink } from './_lib/support';

/** Ссылки. В макете большинство ведёт на «#» или на соседние файлы-макеты —
    реальные адреса ещё не заданы (флаг, см. pages/landing.md). */
export const LINKS = {
  /** «Создать группу» — вход с намерением организатора: без своей организации после входа сразу её создание
      (pages/login.md → «Намерение входа»). */
  start: '/login?intent=organizer',
  how: '#how',
  /** Вход в кабинет организатора (сам кабинет ещё не перенесён — см. pages/login.md). */
  cabinet: '/login',
  /** Пример публичной страницы группы — демо на вымышленных данных (web/app/demo; slug «demo» зарезервирован на бэкенде). */
  publicClub: '/demo',
  /** Лендинг для игроков: каталог групп и вступление. */
  players: '/players',
  /** Поддержка — в боте @volleytime_bot (web/app/_lib/support.ts). */
  help: supportLink('site'),
  privacy: '/privacy',
  terms: '/terms',
} as const;

/** Блок тарифов. true — показать секцию, пункт «Тарифы» в шапке и в подвале.
    false: на запуске сервис бесплатный, credits не продаём (решение 15.10.2026). */
export const PRICING_ENABLED = false;

export interface PricingPlan {
  id: 'start' | 'season' | 'club';
  name: string;
  /** Событий в пакете. null — не утверждено. */
  events: number | null;
  /** Цена пакета, Br. null — не утверждено. */
  price: number | null;
  /** Цена за событие, Br. null — не утверждено. */
  perEvent: number | null;
  featured: boolean;
}

/** Цены совпадают с пакетами credits в API (миграция 0007_credit_prices): 1 событие = 1 credit. */
export const PRICING: { freeEvents: number | null; plans: PricingPlan[] } = {
  freeEvents: 5,
  plans: [
    { id: 'start', name: 'Старт', events: 10, price: 30, perEvent: 3, featured: false },
    { id: 'season', name: 'Сезон', events: 30, price: 82, perEvent: 2.73, featured: true },
    { id: 'club', name: 'Клуб', events: 100, price: 250, perEvent: 2.5, featured: false },
  ],
};

export const NAV_LINKS: { href: string; label: string; pricing?: boolean }[] = [
  { href: '#features', label: 'Возможности' },
  { href: '#how', label: 'Как это работает' },
  { href: '#pricing', label: 'Тарифы', pricing: true },
  { href: '#faq', label: 'Вопросы' },
];

export const MARQUEE = [
  'Запись за два тапа',
  'Лист ожидания',
  'Своя страница группы',
  'Абонементы',
  'Касса',
  'Напоминания в боте',
  'До 3 мест на игрока',
];

export const CHAT: { author?: string; text: string; mine?: boolean }[] = [
  { author: 'Иван', text: 'Кто в среду? Ставьте плюсы' },
  { text: '+1', mine: true },
  { author: 'Маша', text: 'А места ещё есть? Я с подругой' },
  { author: 'Иван', text: 'Скиньте за зал по 15, кто не скинул' },
  { author: 'Денис', text: 'Я не смогу. Кто вместо?' },
];

/** Живая активность в герое: пары «заголовок / подпись», сменяются по кругу. */
export const FEEDS: Record<'joined' | 'freed', { icon: IconName; tone: 'grass' | 'orange'; items: [string, string][] }> = {
  joined: {
    icon: 'check',
    tone: 'grass',
    items: [
      ['Никита записался', 'осталось 2 места'],
      ['Маша записала +1', 'занято 13 из 14'],
      ['Лера оплатила', '+15,00 Br в кассу'],
    ],
  },
  freed: {
    icon: 'bell',
    tone: 'orange',
    items: [
      ['Освободилось место', 'Денис получил приглашение'],
      ['Напоминание отправлено', '12 игрокам · за 2 часа'],
      ['Абонемент заканчивается', 'у Артёма осталась 1 игра'],
    ],
  },
};

export const STEPS: { n: string; title: string; text: string; code?: string; after?: string }[] = [
  { n: '01', title: 'Создайте группу', text: 'Войдите в кабинет организатора через Telegram. Группа будет готова за минуту, первые 5 событий бесплатны.' },
  { n: '02', title: 'Позовите игроков', text: 'Отправьте ссылку-приглашение в чат команды. Вход через Telegram, без паролей.' },
  { n: '03', title: 'Публикуйте игры', text: 'Укажите зал, время, цену и число мест. Запись, очередь и напоминания MiniApp возьмёт на себя.' },
];

export const AUDIENCES: {
  id: 'organizer' | 'player';
  caption: string;
  title: [string, string];
  points: string[];
}[] = [
  {
    id: 'organizer',
    caption: 'Организатору',
    title: ['Меньше рутины,', 'полный зал'],
    points: [
      'Видно, кто придёт и кто уже оплатил',
      'Освободившиеся места заполняются из очереди',
      'Касса и отчёты: приход от оплат — автоматически',
      'Кабинет в браузере для расписания и настроек',
    ],
  },
  {
    id: 'player',
    caption: 'Игроку',
    title: ['Записался', 'и пришёл'],
    points: [
      'Всё внутри Telegram, ничего не нужно скачивать',
      'Состав и свободные места видно заранее',
      'Можно записать с собой друзей',
      'Для игроков сервис бесплатный',
    ],
  },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Нужно ли игрокам что-то устанавливать?',
    a: 'Нет. Запись работает внутри Telegram: игрок открывает ссылку-приглашение, и Mini App запускается прямо в мессенджере. Регистрации и паролей нет.',
  },
  {
    q: 'Как принимать оплату?',
    a: 'Через ЕРИП или онлайн картой. Игрок оплачивает тренировку прямо в Mini App, и сумма сама попадает в кассу, без ручных сверок.',
  },
  {
    q: 'Что будет, если игрок отменит запись?',
    a: 'Место уходит первому в листе ожидания. Сроки, до которых разрешена отмена, вы задаёте в настройках группы.',
  },
  {
    q: 'Сколько групп можно вести?',
    a: 'Сколько угодно. Между группами можно переключаться в кабинете и в Mini App, у каждой свой состав, касса и настройки.',
  },
];

/** Сумма в белорусских рублях: «15,00 Br». null → прочерк. */
export const byn = (n: number | null, digits = 0): string =>
  n === null ? '—' : `${n.toFixed(digits).replace('.', ',')} Br`;
