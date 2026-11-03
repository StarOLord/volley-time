/* ============================================================
   Контент лендинга для игроков (/players). Тезисы — из того, что игрок
   делает в Mini App: каталог групп, вступление, запись и лист ожидания,
   оплата, абонементы, напоминания. Описание — pages/players.md.
   ============================================================ */
import type { IconName } from '@volley/design-system';
import type { FooterColumn } from '../_sections/SiteFooter';
import { CLUBS_ROUTES } from '../clubs/clubs.data';
import { LINKS } from '../landing.data';
import { SUPPORT_LABEL, supportLink } from '../_lib/support';

export const PLAYER_LINKS = {
  catalog: CLUBS_ROUTES.catalog,
  /** Каталог с выбранным городом. */
  city: (city: string) => `${CLUBS_ROUTES.catalog}?city=${encodeURIComponent(city)}`,
  /** Страница города: «Волейбол в Гомеле» (pages/players.md → «Страницы городов»). */
  cityPage: (slug: string) => `${CLUBS_ROUTES.players}/${slug}`,
  how: '#how',
  organizers: CLUBS_ROUTES.organizers,
  help: supportLink('players'),
  privacy: LINKS.privacy,
} as const;

export const PLAYER_NAV: { href: string; label: string }[] = [
  { href: '#cities', label: 'Города' },
  { href: '#features', label: 'Возможности' },
  { href: '#how', label: 'Как вступить' },
  { href: '#faq', label: 'Вопросы' },
];

export const PLAYER_MARQUEE = [
  'Группы по городам',
  'Запись за два тапа',
  'Лист ожидания',
  'Оплата картой и ЕРИП',
  'Абонементы',
  'Друзья с собой',
  'Напоминания в боте',
  'Бесплатно для игроков',
];

/** Живая активность в герое игроков. */
export const PLAYER_FEEDS: { icon: IconName; tone: 'grass' | 'orange'; items: [string, string][]; interval?: number }[] = [
  {
    icon: 'check',
    tone: 'grass',
    items: [
      ['Вы в группе', 'VolleyTime Минск'],
      ['Вы записаны', 'Пт · 19:30 · Открытая игра'],
      ['Оплата прошла', '15,00 Br · картой'],
    ],
  },
  {
    icon: 'bell',
    tone: 'orange',
    interval: 4500,
    items: [
      ['Освободилось место', 'вы первый в листе ожидания'],
      ['Завтра игра', 'Школа №24 · 20:00'],
      ['Заявка принята', 'Либеро Гродно ждёт вас'],
    ],
  },
];

export const PLAYER_CHAT: { author?: string; text: string; mine?: boolean }[] = [
  { text: 'Где в Гомеле поиграть по вечерам?', mine: true },
  { author: 'Олег', text: 'Спроси у Серёги, у них чат есть' },
  { author: 'Серёга', text: 'Скинул ссылку в личку. В четверг уже набрали' },
  { text: 'А на субботу место есть?', mine: true },
  { author: 'Серёга', text: 'Ставь плюс, деньги на карту до пятницы' },
];

export const PLAYER_STEPS: { n: string; title: string; text: string }[] = [
  { n: '01', title: 'Найдите группу', text: 'Выберите город в каталоге и сравните группы: уровень, дни, цену и свободные места.' },
  { n: '02', title: 'Вступите', text: 'В открытую группу — сразу. В закрытую — по заявке: организатор примет её, ответ придёт в Telegram.' },
  { n: '03', title: 'Записывайтесь и играйте', text: 'Запись, оплата и напоминания — в Mini App внутри Telegram. Ничего не нужно устанавливать.' },
];

export const JOIN_MODES: { id: 'open' | 'approval'; caption: string; title: [string, string]; points: string[] }[] = [
  {
    id: 'open',
    caption: 'Свободный вход',
    title: ['Вступили', 'и записались'],
    points: [
      'Кнопка «Вступить» сразу добавляет в группу',
      'Расписание, состав и цены видны до вступления',
      'Записаться на ближайшую игру можно в ту же минуту',
    ],
  },
  {
    id: 'approval',
    caption: 'По заявке',
    title: ['Организатор', 'знакомится с вами'],
    points: [
      'Заявка уходит организатору в одно касание',
      'Ответ приходит сообщением от MiniApp',
      'После одобрения — запись, как в любой группе',
    ],
  },
];

export const PLAYER_FAQ: { q: string; a: string }[] = [
  {
    q: 'Сколько стоит сервис для игрока?',
    a: 'Ничего. Вы платите только организатору за игры или абонемент — по цене, которую он указал на странице группы.',
  },
  {
    q: 'Нужно ли что-то устанавливать?',
    a: 'Нет. Всё работает внутри Telegram: кнопка «Вступить» открывает Mini App. Регистрации и паролей нет.',
  },
  {
    q: 'Как оплатить игру?',
    a: 'Прямо в Mini App: через ЕРИП или картой. Если в группе есть абонементы, сессия спишется при записи и вернётся при отмене.',
  },
  {
    q: 'Что будет, если я не смогу прийти?',
    a: 'Отмените запись в Mini App — место уйдёт первому из листа ожидания. До какого времени можно отменить, решает организатор, срок указан на странице группы.',
  },
  {
    q: 'Почему я не нахожу группу, в которой играют друзья?',
    a: 'Организатор может скрыть группу из каталога. Такая группа открывается только по ссылке — попросите её у организатора или у друзей.',
  },
];

export const PLAYER_FOOTER: FooterColumn[] = [
  {
    title: 'Игрокам',
    links: [
      { href: CLUBS_ROUTES.catalog, label: 'Каталог групп' },
      { href: '#how', label: 'Как вступить' },
      { href: '#faq', label: 'Вопросы' },
    ],
  },
  {
    title: 'Volley Time',
    links: [
      { href: CLUBS_ROUTES.organizers, label: 'Организаторам' },
      { href: supportLink('players'), label: SUPPORT_LABEL, newTab: true },
      { href: LINKS.privacy, label: 'Политика конфиденциальности', newTab: true },
      { href: LINKS.terms, label: 'Условия использования', newTab: true },
    ],
  },
];
