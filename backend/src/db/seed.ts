import { and, eq } from 'drizzle-orm';
import { loadConfig } from '../config/config';
import { createDb, type Db } from './db';
import { addDays, isoWeekday, localDate, MIN, zonedToUtc } from '../shared/time';
import {
  bookings,
  creditAccounts,
  creditOperations,
  events,
  ledgerEntries,
  payments,
  plans,
  subscriptionMovements,
  subscriptions,
  DEFAULT_ORG_SETTINGS,
  invites,
  memberships,
  orgAccess,
  organizations,
  reservedSlugs,
  sportDictionaries,
  users,
  venues,
  type Role,
} from './schema';

/* Сиды из текущих демо-данных фронта (web/app/*.data.ts): staging выглядит как сегодняшнее демо.
   Идемпотентны — повторный запуск ничего не дублирует.
   SEED_OWNER_TG_ID — ваш Telegram id: станете владельцем VolleyTime Минск и СпайкКлуб и войдёте в кабинет. */

const RESERVED = ['cabinet', 'login', 'mini', 'clubs', 'players', 'admin', 'help', 'api', 'app', 'static', 'demo', 'terms', 'privacy', 'support'];

const DICTIONARIES = [
  ...['novice:Начальный', 'mid:Средний', 'pro:Продвинутый'].map((x, i) => ({ kind: 'level', x, i })),
  ...['outside:Доигровщик', 'setter:Связующий', 'libero:Либеро', 'middle:Центральный', 'opposite:Диагональный'].map((x, i) => ({ kind: 'position', x, i })),
  ...['6x6:Классика 6×6', 'beach2:Пляж 2×2', 'beach4:Пляж 4×4', 'mix:Микст'].map((x, i) => ({ kind: 'format', x, i })),
].map(({ kind, x, i }) => {
  const [code, label] = x.split(':');
  return { sport: 'volleyball', kind, code, label, sort: i };
});

interface SeedUser {
  tgId: number;
  first: string;
  last?: string;
  tg: string;
}

const OWNER: SeedUser = { tgId: Number(process.env.SEED_OWNER_TG_ID) || 100_000_001, first: 'Иван', last: 'Петренко', tg: 'ivan_petrenko' };

// Игроки VolleyTime Минск (web/app/cabinet/members/members.data.ts)
const PLAYERS: [string, string][] = [
  ['Артём', 'artem_k'], ['Никита', 'nikita_v'], ['Маша', 'masha_spike'], ['Лера', 'lera_b'], ['Игорь', 'igor_libero'],
  ['Соня', 'sonya_ace'], ['Денис', 'denis_m'], ['Юля', 'yulia_c'], ['Стас', 'stas_block'], ['Катя', 'katya_set'],
  ['Паша', 'pasha_p'], ['Даша', 'dasha_d'], ['Лёша', 'lyosha_a'], ['Оля', 'olya_o'],
];

interface SeedOrg {
  slug: string;
  name: string;
  city: string;
  district: string;
  level: string;
  description: string;
  listed: boolean;
  joinMode: 'open' | 'approval';
  since: string;
  logoKey?: string;
  owner: SeedUser;
  venues: { name: string; address: string; rateKop?: number }[];
  invite?: string;
  access: 'credits' | 'none';
  credits: number;
}

const tg = (n: number) => 100_000_100 + n;

const ORGS: SeedOrg[] = [
  {
    slug: 'vt-minsk',
    name: 'VolleyTime Минск',
    city: 'Минск',
    district: 'Центр и Партизанский',
    level: 'mid',
    description:
      'Вечерние игры среднего уровня и утренние тренировки по средам.\n' +
      'Играем классику 6×6 с 2019 года: четыре игры в неделю в двух залах. Основной состав — средний уровень, на «Открытую игру» по пятницам ждём и новичков.\n' +
      'Состав, лист ожидания и оплата — в Telegram. Перед первой игрой организатор напишет и подскажет, какой зал и вход.',
    listed: true,
    joinMode: 'approval',
    since: '2019',
    logoKey: '/demo/org-vt-minsk.svg',
    owner: OWNER,
    venues: [
      { name: 'Школа №24, малый зал', address: 'ул. Кропоткина 91', rateKop: 1500 },
      { name: 'СК «Заслонова»', address: 'ул. Заслонова 27', rateKop: 2000 },
      { name: 'Школа №3, большой зал', address: 'пр. Независимости 45', rateKop: 2500 },
    ],
    invite: '7gK4nT',
    access: 'credits',
    credits: 32,
  },
  {
    slug: 'spaykklub',
    name: 'СпайкКлуб',
    city: 'Минск',
    district: 'Уручье',
    level: 'novice',
    description: 'Новая группа: набираем первый состав.',
    listed: true,
    joinMode: 'open',
    since: '2026',
    owner: OWNER,
    venues: [],
    invite: 'spK9qa',
    access: 'none',
    credits: 0,
  },
  ...(
    [
      ['minskvoley', 'МинскВолей · Воскресные', 'Минск', 'Фрунзенский', 'novice', 'Спокойные воскресные игры для тех, кто только начинает.', true, 'open', '2024', ['Ольга', 'Семенюк', 'olga_volley'], ['Гимназия №10', 'ул. Притыцкого 17']],
      ['setka-minsk', 'Сетка · женский волейбол', 'Минск', 'Каменная Горка', 'novice', 'Женская группа: тренировка с тренером и игра в конце.', true, 'approval', '2022', ['Анна', 'Ковальчук', 'anna_setka'], ['СШ №212', 'ул. Лобанка 32']],
      ['pvt-volley', 'ПВТ Волейбол', 'Минск', 'Парк высоких технологий', 'mid', 'Корпоративная группа резидентов ПВТ.', false, 'approval', '2021', ['Дмитрий', 'Лис', 'dlis'], ['Спортзал ПВТ', 'ул. Купревича 1/1']],
      ['smash-gomel', 'Смэш Гомель', 'Гомель', 'Центр', 'mid', 'Три игры в неделю, крепкий средний уровень.', true, 'open', '2020', ['Сергей', 'Мороз', 'smash_gomel'], ['ГГУ им. Скорины, зал №2', 'ул. Советская 104']],
      ['pesok-brest', 'Песок · пляжный волейбол', 'Брест', 'Гребной канал', 'novice', 'Пляжка 2×2 и 4×4 на открытых кортах с мая по сентябрь.', true, 'open', '2023', ['Кирилл', 'Гаврилюк', 'pesok_brest'], ['Корты «Гребной канал»', 'ул. Сосновая 1']],
      ['libero-grodno', 'Либеро Гродно', 'Гродно', 'Девятовка', 'pro', 'Сильный состав, бывшие разрядники. Вход после просмотра.\nИграем быстро и по позициям. Перед вступлением — одна пробная игра, после неё организатор примет заявку.', true, 'approval', '2018', ['Павел', 'Жук', 'libero_grodno'], ['ДС «Неман»', 'ул. Коммунальная 3']],
      ['vitebsk-mix', 'Витебск Микст', 'Витебск', 'Билево', 'novice', 'Смешанные составы, тёплая атмосфера, после игры — чай.\nМикст для всех уровней: делим на команды так, чтобы было интересно всем. Отличное место, чтобы начать.', true, 'open', '2022', ['Марина', 'Ладутько', 'vitebsk_mix'], ['СШ №40', 'пр. Строителей 17']],
      ['ace-mogilev', 'Эйс Могилёв', 'Могилёв', 'Ленинский', 'mid', 'Классика 6×6 по вторникам и турнир-микст по субботам.\nВо вторник — игра на время, в субботу — мини-турнир на три команды. Уровень средний, новичкам рады в субботу.', true, 'open', '2021', ['Алексей', 'Бондарь', 'ace_mogilev'], ['МГУ им. Кулешова, игровой зал', 'ул. Космонавтов 1']],
    ] as const
  ).map(([slug, name, city, district, level, description, listed, joinMode, since, [first, last, handle], [vName, vAddr]], i): SeedOrg => ({
    slug,
    name,
    city,
    district,
    level,
    description,
    listed,
    joinMode,
    since,
    owner: { tgId: tg(50 + i), first, last, tg: handle },
    venues: [{ name: vName, address: vAddr }],
    access: 'credits',
    credits: 10,
  })),
];

async function upsertUser(db: Db, u: SeedUser) {
  const [row] = await db
    .insert(users)
    .values({ tgId: u.tgId, firstName: u.first, lastName: u.last ?? null, tgUsername: u.tg })
    .onConflictDoUpdate({ target: users.tgId, set: { firstName: u.first, lastName: u.last ?? null, tgUsername: u.tg } })
    .returning();
  return row;
}

async function addMember(db: Db, orgId: string, userId: string, role: Role, status: 'active' | 'requested' | 'blocked', joinedVia: 'created' | 'catalog' | 'invite' = 'catalog') {
  const now = new Date();
  await db
    .insert(memberships)
    .values({ orgId, userId, role, status, joinedVia, joinedAt: status === 'active' ? now : null, requestedAt: status === 'requested' ? now : null })
    .onConflictDoNothing();
}

export async function seed(db: Db) {
  await db.insert(reservedSlugs).values(RESERVED.map(slug => ({ slug }))).onConflictDoNothing();
  await db.insert(sportDictionaries).values(DICTIONARIES).onConflictDoNothing();

  const orgIds: Record<string, string> = {};
  for (const o of ORGS) {
    const owner = await upsertUser(db, o.owner);
    const createdAt = new Date(`${o.since}-01-15T12:00:00Z`);
    await db
      .insert(organizations)
      .values({
        slug: o.slug,
        name: o.name,
        city: o.city,
        district: o.district,
        level: o.level,
        description: o.description,
        listed: o.listed,
        joinMode: o.joinMode,
        logoKey: o.logoKey,
        settings: { ...DEFAULT_ORG_SETTINGS, maxSeatsPerPlayer: 3, cancelCutoffMin: 360 },
        createdAt,
      })
      .onConflictDoNothing();
    const [org] = await db.select().from(organizations).where(eq(organizations.slug, o.slug));
    orgIds[o.slug] = org.id;
    await addMember(db, org.id, owner.id, 'owner', 'active', 'created');
    await db.insert(orgAccess).values({ orgId: org.id, kind: o.access }).onConflictDoNothing();
    const [acc] = await db.insert(creditAccounts).values({ orgId: org.id, balance: o.credits }).onConflictDoNothing().returning();
    // Баланс = сумма операций
    if (acc && o.credits > 0) await db.insert(creditOperations).values({ orgId: org.id, kind: 'grant', delta: o.credits, comment: 'Начальный баланс' });
    const existingVenues = await db.select().from(venues).where(eq(venues.orgId, org.id));
    for (const v of o.venues) {
      if (!existingVenues.some(e => e.name === v.name)) await db.insert(venues).values({ orgId: org.id, ...v });
    }
    if (o.invite) await db.insert(invites).values({ orgId: org.id, code: o.invite, createdBy: owner.id }).onConflictDoNothing();
  }

  // Состав VolleyTime Минск: 14 активных (Никита — организатор), гость, 2 заявки, заблокированный
  const vt = orgIds['vt-minsk'];
  const [{ ownerId }] = await db.select({ ownerId: memberships.userId }).from(memberships).where(and(eq(memberships.orgId, vt), eq(memberships.role, 'owner')));
  for (const [i, [first, handle]] of PLAYERS.entries()) {
    const u = await upsertUser(db, { tgId: tg(i + 1), first, tg: handle });
    await addMember(db, vt, u.id, i === 1 ? 'organizer' : 'player', 'active');
  }
  const extra: [SeedUser, Role, 'active' | 'requested' | 'blocked'][] = [
    [{ tgId: tg(30), first: 'Вадим', tg: 'vadim_guest' }, 'guest', 'active'],
    [{ tgId: tg(31), first: 'Полина', tg: 'polina_r' }, 'player', 'requested'],
    [{ tgId: tg(32), first: 'Егор', tg: 'egor_c' }, 'player', 'requested'],
    [{ tgId: tg(33), first: 'Роман', tg: 'roman_x' }, 'player', 'blocked'],
  ];
  for (const [u, role, status] of extra) {
    const row = await upsertUser(db, u);
    await addMember(db, vt, row.id, role, status);
  }

  // Ближайшие игры VolleyTime Минск (как в демо кабинета): по одной на шаблон, с записями игроков
  if ((await db.$count(events, eq(events.orgId, vt))) === 0) {
    const vtVenues = await db.select().from(venues).where(eq(venues.orgId, vt));
    const players = await db.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.orgId, vt), eq(memberships.status, 'active')));
    const venueId = (name: string) => vtVenues.find(v => v.name.startsWith(name))?.id ?? null;
    const today = localDate(new Date(), 'Europe/Minsk');
    const games: [string, number, string, string, number, number, number][] = [
      // название, день недели, время, зал, мест, цена (коп.), записано
      ['Основа', 3, '20:00', 'Школа №24', 14, 1500, 12],
      ['Утренняя', 3, '08:00', 'Школа №24', 12, 1200, 6],
      ['Открытая игра', 5, '19:30', 'СК «Заслонова»', 14, 1500, 9],
      ['Микст', 7, '10:00', 'Школа №24', 14, 1500, 14],
    ];
    for (const [title, weekday, time, venue, capacity, priceKop, taken] of games) {
      let d = addDays(today, 1);
      while (isoWeekday(d) !== weekday) d = addDays(d, 1);
      const startsAt = zonedToUtc(d, time, 'Europe/Minsk');
      const [ev] = await db
        .insert(events)
        .values({
          orgId: vt,
          venueId: venueId(venue),
          title,
          startsAt,
          durationMin: 120,
          capacity,
          priceKop,
          maxSeatsPerPlayer: 3,
          cancelCutoffMin: 360,
          bookingClosesAt: new Date(startsAt.getTime() - 120 * MIN),
          status: 'open',
          publishedAt: new Date(),
          seatsTaken: Math.min(taken, players.length),
        })
        .returning();
      const rows = await db
        .insert(bookings)
        .values(players.slice(0, taken).map((p, i) => ({ eventId: ev.id, userId: p.userId, seats: 1, amountKop: priceKop, payStatus: i % 5 === 4 ? ('pending' as const) : ('paid' as const) })))
        .returning();
      // «Оплачено» — подтверждённым платежом и приходом в кассу, как в жизни
      for (const [i, b] of rows.filter(r => r.payStatus === 'paid').entries()) {
        const method = i % 2 ? ('transfer' as const) : ('cash' as const);
        const [p] = await db
          .insert(payments)
          .values({ orgId: vt, userId: b.userId, purpose: 'booking', bookingId: b.id, method, amountKop: priceKop, status: 'succeeded', confirmedAt: new Date(), confirmedBy: ownerId })
          .returning();
        await db.insert(ledgerEntries).values({ orgId: vt, kind: 'income', category: 'training_fee', amountKop: priceKop, method, occurredAt: new Date(), userId: b.userId, eventId: ev.id, paymentId: p.id, createdBy: ownerId });
      }
    }
  }

  // Абонементы VolleyTime Минск (web/app/cabinet/plans/plans.data.ts)
  if ((await db.$count(plans, eq(plans.orgId, vt))) === 0) {
    const created = await db
      .insert(plans)
      .values([
        { orgId: vt, name: '4 сессии', kind: 'sessions', sessions: 4, priceKop: 6000, validDays: 30, status: 'sale' },
        { orgId: vt, name: '8 сессий', kind: 'sessions', sessions: 8, priceKop: 11000, validDays: 45, status: 'sale', popular: true },
        { orgId: vt, name: '12 сессий', kind: 'sessions', sessions: 12, priceKop: 15000, validDays: 60, status: 'sale' },
        { orgId: vt, name: 'Безлимит / месяц', kind: 'unlimited', sessions: null, priceKop: 18000, validDays: 30, status: 'draft' },
      ])
      .returning();
    const players = await db.select({ userId: memberships.userId }).from(memberships).where(and(eq(memberships.orgId, vt), eq(memberships.status, 'active'), eq(memberships.role, 'player')));
    const now = Date.now();
    const subsSeed: [number, number, number][] = [
      // план, осталось, дней до конца
      [1, 5, 20], [0, 2, 3], [1, 8, 40], [2, 11, 55], [1, 3, 15],
    ];
    for (const [i, [planIdx, left, days]] of subsSeed.entries()) {
      const plan = created[planIdx];
      const userId = players[i + 2]?.userId;
      if (!userId) break;
      const startsAt = new Date(now - (plan.validDays! - days) * 86_400_000);
      const [sub] = await db
        .insert(subscriptions)
        .values({ orgId: vt, userId, planId: plan.id, name: plan.name, kind: plan.kind, sessionsTotal: plan.sessions, sessionsLeft: left, validDays: plan.validDays, priceKop: plan.priceKop, status: 'active', startsAt, expiresAt: new Date(now + days * 86_400_000), createdBy: ownerId })
        .returning();
      await db.insert(subscriptionMovements).values([
        { subscriptionId: sub.id, delta: plan.sessions!, reason: 'purchase' as const, createdBy: ownerId, createdAt: startsAt },
        { subscriptionId: sub.id, delta: left - plan.sessions!, reason: 'adjust' as const, createdBy: ownerId },
      ]);
      const [p] = await db
        .insert(payments)
        .values({ orgId: vt, userId, purpose: 'subscription', subscriptionId: sub.id, method: 'transfer', amountKop: plan.priceKop, status: 'succeeded', confirmedAt: startsAt, confirmedBy: ownerId })
        .returning();
      await db.insert(ledgerEntries).values({ orgId: vt, kind: 'income', category: 'subscription', amountKop: plan.priceKop, method: 'transfer', occurredAt: startsAt, userId, paymentId: p.id, createdBy: ownerId });
    }
    // Расходы: аренда залов и мячи
    await db.insert(ledgerEntries).values([
      { orgId: vt, kind: 'expense', category: 'rent', amountKop: 4200, method: 'transfer', occurredAt: new Date(now - 2 * 86_400_000), comment: 'Школа №24, малый зал', createdBy: ownerId },
      { orgId: vt, kind: 'expense', category: 'rent', amountKop: 4000, method: 'cash', occurredAt: new Date(now - 9 * 86_400_000), comment: 'СК «Заслонова»', createdBy: ownerId },
      { orgId: vt, kind: 'expense', category: 'balls', amountKop: 2800, method: 'cash', occurredAt: new Date(now - 12 * 86_400_000), comment: 'Мячи Mikasa ×2', createdBy: ownerId },
    ]);
  }

  // Платформенный админ (локально — тот же владелец)
  if (process.env.SEED_ADMIN_TG_ID) {
    await db.update(users).set({ isAdmin: true }).where(eq(users.tgId, Number(process.env.SEED_ADMIN_TG_ID)));
  }
  const vtActive = await db.$count(memberships, and(eq(memberships.orgId, vt), eq(memberships.status, 'active')));
  return { orgs: Object.keys(orgIds).length, vtActive };
}

if (require.main === module) {
  const { client, db } = createDb(loadConfig().DATABASE_URL, 1);
  seed(db)
    .then(r => console.log(`seeded: ${r.orgs} organizations, VolleyTime Минск — ${r.vtActive} active members`))
    .catch(e => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => client.end());
}
