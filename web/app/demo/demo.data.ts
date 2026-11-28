/* ============================================================
   Демо-данные для страницы «Пример группы» (/demo).
   Публичная страница группы с вымышленным клубом — без обращения к API,
   чтобы с лендинга можно было показать, как всё выглядит в заполненном виде.
   Форма — ClubPageDto (как у GET /api/v1/clubs/:slug), рендер — тот же ClubPage.
   ============================================================ */
import type { ClubPageDto } from '../clubs/clubs.api';
import { joinDeepLink, miniAppLink } from '../clubs/clubs.data';

// «demo» зарезервирован на бэкенде — демо не пересекается ни с одной настоящей группой (в сидах staging есть vt-minsk)
const SLUG = 'demo';
const pad = (n: number) => String(n).padStart(2, '0');

/** Ближайшая дата через offset дней, время — локальное минское (UTC+3). */
const at = (now: Date, offset: number, time: string) => {
  const d = new Date(now.getTime() + offset * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${time}:00+03:00`;
};

/** Вымышленный клуб для демонстрации. Даты игр считаются от текущего дня. */
export function demoClub(now = new Date()): ClubPageDto {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    slug: SLUG,
    name: 'VolleyTime Минск',
    sport: 'volleyball',
    city: 'Минск',
    district: 'Центр',
    level: 'mid',
    description: [
      'Любительский волейбол в центре Минска: ровные составы и игра в удовольствие.',
      'Собираемся несколько раз в неделю на крытых площадках. Делим игроков по уровню, чтобы было интересно и новичкам, и тем, кто играет давно.',
      'Записаться можно на любую игру — свободные места и лист ожидания видно сразу. Оплата через ЕРИП или картой онлайн, касса и абонементы ведутся в Mini App.',
    ].join('\n'),
    logoUrl: '/demo/org-vt-minsk.svg',
    listed: true,
    joinMode: 'open',
    players: 48,
    since: '2021-09-01T00:00:00+03:00',
    organizer: { name: 'Алексей Громов', tg: null, photoUrl: null },
    venues: [
      { name: 'Школа №24, большой зал', address: 'ул. Казинца, 24' },
      { name: 'СК «Олимпийский»', address: 'пр. Победителей, 20' },
    ],
    rules: {
      cancelCutoffMin: 180,
      maxSeatsPerPlayer: 3,
      paymentMethods: ['erip', 'cash'],
      erip: { link: null, account: '34462-1-3', path: 'Сервис E-POS\nE-POS оплата товаров и услуг' },
    },
    events: [
      { id: 'd1', title: 'Открытая игра', startsAt: at(now, 1, '20:00'), durationMin: 120, venue: 'Школа №24, большой зал', coach: 'Андрей Ковалёв', note: null, priceKop: 1500, capacity: 16, taken: 12, waitlist: 2, closed: false },
      { id: 'd2', title: 'Микст', startsAt: at(now, 3, '10:00'), durationMin: 120, venue: 'СК «Олимпийский»', coach: null, note: 'Играем миксом: в каждой команде минимум две девушки', priceKop: 1500, capacity: 14, taken: 14, waitlist: 3, closed: false },
      { id: 'd3', title: 'Игра в большом зале', startsAt: at(now, 6, '11:00'), durationMin: 180, venue: 'СК «Олимпийский»', coach: null, note: null, priceKop: 1800, capacity: 18, taken: 9, waitlist: 0, closed: false },
      { id: 'd4', title: 'Разбор техники приёма', startsAt: at(now, 8, '19:30'), durationMin: 120, venue: 'Школа №24, большой зал', coach: 'Андрей Ковалёв', note: null, priceKop: 1500, capacity: 12, taken: 7, waitlist: 0, closed: false },
    ],
    plans: [
      { id: 'p1', name: '8 игр · месяц', kind: 'sessions', priceKop: 11000, perSessionKop: 1375, validDays: 30, popular: true },
      { id: 'p2', name: 'Безлимит · месяц', kind: 'unlimited', priceKop: 16000, perSessionKop: null, validDays: 30, popular: false },
    ],
    timezone: 'Europe/Minsk',
    currency: 'BYN',
    links: { join: joinDeepLink(SLUG), miniApp: miniAppLink(SLUG) },
    myStatus: null,
  };
}
