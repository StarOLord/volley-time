/* Схема БД (BACKEND_PLAN §4). Имена нейтральные — без volley (§2).
   Деньги — integer копейки (`*_kop`), время — timestamptz UTC, id — uuid v7 (генерирует приложение).
   Колонки в коде camelCase, в БД snake_case (drizzle casing). Таблицы этапов 2+ добавляются миграциями. */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';

const id = () => uuid().primaryKey().$defaultFn(() => uuidv7());
const ts = () => timestamp({ withTimezone: true, mode: 'date' });
const createdAt = () => ts().notNull().defaultNow();

/* ---------- Пользователи и сессии ---------- */

export const users = pgTable(
  'users',
  {
    id: id(),
    tgId: bigint({ mode: 'number' }).notNull(),
    tgUsername: text(),
    firstName: text().notNull(),
    lastName: text(),
    photoUrl: text(),
    locale: text().notNull().default('ru'),
    botBlockedAt: ts(),
    /** Блокировка платформой (админка). */
    blockedAt: ts(),
    isAdmin: boolean().notNull().default(false),
    /** Отключённые категории уведомлений в боте (лента — всегда). */
    notificationSettings: jsonb().$type<NotificationSettings>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [uniqueIndex('users_tg_id_uq').on(t.tgId)],
);

export interface NotificationSettings {
  /** Категория → слать ли в бот. Нет ключа — слать. */
  telegram?: Partial<Record<string, boolean>>;
  /** Напоминание о записи в бот: on — слать ли (нет — слать), lead — за сколько до начала (нет — за 2 ч, 25.11.2026).
   *  '2h' — старый ключ «вкл/выкл» до появления выбора времени: false = выключено. (За 24 ч не отправляются — 04.11.2026.) */
  reminders?: { on?: boolean; lead?: ReminderLead; '2h'?: boolean };
}

/** За сколько до начала напоминать: игрок выбирает в Mini App (по умолчанию — за 2 ч). */
export type ReminderLead = '2h' | '1h';

/** Настройка напоминания игрока с умолчаниями: включено, за 2 ч. */
export function reminderOf(s: NotificationSettings | null | undefined): { on: boolean; lead: ReminderLead } {
  const r = s?.reminders;
  return { on: r?.on ?? r?.['2h'] !== false, lead: r?.lead === '1h' ? '1h' : '2h' };
}

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** sha256 токена — сам токен в БД не хранится. */
    tokenHash: text().notNull(),
    /** cookie — веб-кабинет; bearer — Mini App. */
    kind: text({ enum: ['cookie', 'bearer'] }).notNull(),
    userAgent: text(),
    createdAt: createdAt(),
    expiresAt: ts().notNull(),
  },
  t => [uniqueIndex('sessions_token_hash_uq').on(t.tokenHash), index('sessions_user_idx').on(t.userId)],
);

/* ---------- Организации ---------- */

export interface OrgSettings {
  subscriptionsEnabled: boolean;
  maxSeatsPerPlayer: number;
  cancelCutoffMin: number;
  paymentMethods: { cash: boolean; transfer: boolean; erip: boolean; card: boolean };
  /** Реквизиты для перевода — показываются игроку. */
  transferDetails: string;
  /** Свой ЕРИП организации (без провайдера): платёжная ссылка pay.raschet.by / QR, лицевой счёт и путь в дереве ЕРИП.
   *  Игрок платит сам и отмечает «оплатил», организатор подтверждает — как перевод. */
  erip: { link: string | null; account: string; path: string };
  notifyOrganizers: { telegram: boolean };
  /** Уведомления в бот, которые группа включает и выключает (вкладка «Уведомления»). Выключенное остаётся в ленте.
   *  Остальные типы не настраиваются: одни уходят всегда (освободилось место, заявка, оплата на подтверждение),
   *  «игрок записался», «игрок отменил запись» и напоминание за 24 ч не отправляются вовсе (решение продукта 04.11.2026). */
  notify: OrgNotifySettings;
}

export interface OrgNotifySettings {
  /** Игрокам: опубликована новая тренировка или серия. */
  newEvent: boolean;
  /** Игрокам: напоминание за 2 ч до начала с «Подтверждаю / Не смогу». */
  reminder2h: boolean;
  /** Организаторам: игрок вступил в группу (по приглашению или при свободном входе). */
  memberJoined: boolean;
  /** Организаторам: итог тренировки после события. */
  eventSummary: boolean;
  /** Организаторам: еженедельный отчёт по понедельникам. */
  weeklyReport: boolean;
  /** Игрокам: в абонементе осталась одна тренировка, а следующего нет — через 2 ч после списания предпоследней (27.11.2026). */
  subLastSession: boolean;
  /** Игрокам: тренировка не оплачена — через сутки после её начала, один раз (27.11.2026). */
  debtReminder: boolean;
}

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  subscriptionsEnabled: true,
  maxSeatsPerPlayer: 2,
  cancelCutoffMin: 240,
  // Новая группа не принимает оплату, пока организатор сам не включит способы (решение 04.11.2026)
  paymentMethods: { cash: false, transfer: false, erip: false, card: false },
  transferDetails: '',
  erip: { link: null, account: '', path: '' },
  notifyOrganizers: { telegram: true },
  notify: { newEvent: true, reminder2h: true, memberJoined: true, eventSummary: true, weeklyReport: true, subLastSession: true, debtReminder: true },
};

/** Настройки группы с умолчаниями; вложенный `notify` дополняется по ключам (новые ключи у старых групп). */
export function orgSettingsOf(s: Partial<OrgSettings> | null | undefined): OrgSettings {
  return { ...DEFAULT_ORG_SETTINGS, ...s, notify: { ...DEFAULT_ORG_SETTINGS.notify, ...s?.notify } };
}

export const organizations = pgTable(
  'organizations',
  {
    id: id(),
    slug: text().notNull(),
    name: text().notNull(),
    sport: text().notNull().default('volleyball'),
    city: text().notNull(),
    district: text(),
    description: text().notNull().default(''),
    timezone: text().notNull().default('Europe/Minsk'),
    currency: text().notNull().default('BYN'),
    logoKey: text(),
    /** Уровень группы (скрыт в продукте, хранится): код из sport_dictionaries kind=level. */
    level: text(),
    listed: boolean().notNull().default(true),
    joinMode: text({ enum: ['open', 'approval'] }).notNull().default('open'),
    settings: jsonb().$type<OrgSettings>().notNull().default(DEFAULT_ORG_SETTINGS),
    archivedAt: ts(),
    blockedAt: ts(),
    blockedReason: text(),
    /** Скрыта из каталога модерацией (жалобы): страница по ссылке работает, в каталоге группы нет. */
    catalogHiddenAt: ts(),
    catalogHiddenReason: text(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    uniqueIndex('organizations_slug_uq').on(t.slug),
    index('organizations_sport_idx').on(t.sport),
    index('organizations_catalog_name_trgm')
      .using('gin', sql`${t.name} gin_trgm_ops`)
      .where(sql`${t.listed} and ${t.archivedAt} is null`),
    index('organizations_catalog_city_trgm')
      .using('gin', sql`${t.city} gin_trgm_ops`)
      .where(sql`${t.listed} and ${t.archivedAt} is null`),
    index('organizations_catalog_district_trgm')
      .using('gin', sql`${t.district} gin_trgm_ops`)
      .where(sql`${t.listed} and ${t.archivedAt} is null`),
  ],
);

/** Адреса разделов сайта: короткая ссылка группы — volleytime.app/<slug>. */
export const reservedSlugs = pgTable('reserved_slugs', { slug: text().primaryKey() });

export const ROLES = ['owner', 'organizer', 'player', 'guest'] as const;
export type Role = (typeof ROLES)[number];
export const MEMBERSHIP_STATUSES = ['active', 'requested', 'declined', 'blocked', 'left'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const memberships = pgTable(
  'memberships',
  {
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text({ enum: ROLES }).notNull().default('player'),
    status: text({ enum: MEMBERSHIP_STATUSES }).notNull(),
    joinedVia: text({ enum: ['catalog', 'invite', 'created', 'bot'] }).notNull(),
    requestedAt: ts(),
    decidedBy: uuid().references(() => users.id),
    decidedAt: ts(),
    joinedAt: ts(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    primaryKey({ columns: [t.orgId, t.userId] }),
    index('memberships_org_status_idx').on(t.orgId, t.status),
    index('memberships_user_idx').on(t.userId),
  ],
);

export const invites = pgTable(
  'invites',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    code: text().notNull(),
    createdBy: uuid()
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    revokedAt: ts(),
  },
  t => [uniqueIndex('invites_code_uq').on(t.code), index('invites_org_idx').on(t.orgId)],
);

export const venues = pgTable(
  'venues',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    address: text().notNull().default(''),
    /** Аренда в час, копейки; null — не указана. */
    rateKop: integer(),
    archivedAt: ts(),
    createdAt: createdAt(),
  },
  t => [index('venues_org_idx').on(t.orgId)],
);

/** Тренеры группы — справочник, как залы (25.11.2026): имя, по желанию — участник группы (фото из Telegram).
    Удаление — архивом: прошедшие события остаются со своим тренером. */
export const coaches = pgTable(
  'coaches',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    archivedAt: ts(),
    createdAt: createdAt(),
  },
  t => [index('coaches_org_idx').on(t.orgId)],
);

/* ---------- Доступ к сервису (credits / бесплатный период) ---------- */

export const orgAccess = pgTable('org_access', {
  orgId: uuid()
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  kind: text({ enum: ['credits', 'none', 'requested', 'trial'] }).notNull().default('none'),
  trialUntil: ts(),
  requestedAt: ts(),
  decidedBy: uuid().references(() => users.id),
  updatedAt: createdAt(),
});

export const creditAccounts = pgTable(
  'credit_accounts',
  {
    orgId: uuid()
      .primaryKey()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    /** Всегда = сумма credit_operations.delta организации. */
    balance: integer().notNull().default(0),
  },
  t => [check('credit_accounts_balance_ck', sql`${t.balance} >= 0`)],
);

/* ---------- Уведомления ---------- */

export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orgId: uuid().references(() => organizations.id, { onDelete: 'cascade' }),
    audience: text({ enum: ['player', 'organizer'] }).notNull(),
    category: text().notNull(),
    /** Ключ шаблона (тексты — шаблонами, §2). */
    template: text().notNull(),
    params: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    action: jsonb().$type<NotificationAction | null>(),
    readAt: ts(),
    createdAt: createdAt(),
  },
  t => [index('notifications_user_idx').on(t.userId, t.createdAt)],
);

export interface NotificationAction {
  kind: string;
  [k: string]: unknown;
}

export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: id(),
    notificationId: uuid()
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    channel: text({ enum: ['telegram'] }).notNull(),
    status: text({ enum: ['queued', 'sent', 'failed', 'skipped'] }).notNull(),
    tgMessageId: bigint({ mode: 'number' }),
    error: text(),
    sentAt: ts(),
    createdAt: createdAt(),
  },
  t => [index('notification_deliveries_notification_idx').on(t.notificationId)],
);

/* ---------- Справочники, аудит, outbox ---------- */

export const sportDictionaries = pgTable(
  'sport_dictionaries',
  {
    sport: text().notNull(),
    kind: text().notNull(),
    code: text().notNull(),
    label: text().notNull(),
    sort: integer().notNull().default(0),
  },
  t => [primaryKey({ columns: [t.sport, t.kind, t.code] })],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    orgId: uuid().references(() => organizations.id, { onDelete: 'set null' }),
    actorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    action: text().notNull(),
    target: text(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    at: createdAt(),
  },
  t => [index('audit_log_org_idx').on(t.orgId, t.at)],
);

export const outbox = pgTable(
  'outbox',
  {
    id: id(),
    type: text().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    attempts: integer().notNull().default(0),
    lastError: text(),
    createdAt: createdAt(),
    publishedAt: ts(),
  },
  t => [index('outbox_unpublished_idx').on(t.createdAt).where(sql`${t.publishedAt} is null`)],
);

/** Идемпотентность мутаций (`Idempotency-Key`). */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: uuid().notNull(),
    key: text().notNull(),
    method: text().notNull(),
    path: text().notNull(),
    status: integer().notNull(),
    response: jsonb(),
    createdAt: createdAt(),
  },
  t => [primaryKey({ columns: [t.userId, t.key] })],
);

/* ---------- Этап 2: события, серии, запись, лист ожидания ---------- */

export interface SeriesRule {
  /** ISO-дни недели: 1 — пн … 7 — вс. */
  weekdays: number[];
  /** «20:00» — местное время организации. */
  time: string;
  /** Последний день серии (YYYY-MM-DD, включительно); null — без конца. */
  until: string | null;
}

export interface SeriesTemplate {
  title: string;
  venueId: string | null;
  durationMin: number;
  capacity: number;
  priceKop: number;
  maxSeatsPerPlayer: number;
  cancelCutoffMin: number;
  /** Запись закрывается за N минут до начала. */
  closeBeforeMin: number;
  /** Запись открывается за N минут до начала; null — сразу после публикации. */
  openBeforeMin: number | null;
  publish: boolean;
  /** Тренер и заметка для игроков (25.11.2026); в старых шаблонах полей нет — значит null. */
  coachId?: string | null;
  note?: string | null;
}

export const eventSeries = pgTable(
  'event_series',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    rule: jsonb().$type<SeriesRule>().notNull(),
    template: jsonb().$type<SeriesTemplate>().notNull(),
    /** До какого дня (YYYY-MM-DD, местного) события уже созданы. */
    materializedUntil: text().notNull(),
    createdBy: uuid().references(() => users.id),
    stoppedAt: ts(),
    createdAt: createdAt(),
  },
  t => [index('event_series_org_idx').on(t.orgId)],
);

export const EVENT_STATUSES = ['draft', 'open', 'closed', 'cancelled', 'finished'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const events = pgTable(
  'events',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    seriesId: uuid().references(() => eventSeries.id, { onDelete: 'set null' }),
    venueId: uuid().references(() => venues.id),
    /** Тренер из справочника группы; null — «Без тренера». */
    coachId: uuid().references(() => coaches.id, { onDelete: 'set null' }),
    /** Заметка организатора для игроков (до 300 символов): что взять, как пройти, формат. */
    note: text(),
    title: text().notNull(),
    startsAt: ts().notNull(),
    durationMin: integer().notNull(),
    capacity: integer().notNull(),
    priceKop: integer().notNull().default(0),
    maxSeatsPerPlayer: integer().notNull(),
    cancelCutoffMin: integer().notNull(),
    /** null — сразу после публикации. */
    bookingOpensAt: ts(),
    bookingClosesAt: ts().notNull(),
    status: text({ enum: EVENT_STATUSES }).notNull().default('draft'),
    /** Места активных записей — меняется в той же транзакции, что и записи. */
    seatsTaken: integer().notNull().default(0),
    /** Места, удержанные за предложениями из листа ожидания (окно 30 мин). */
    seatsHeld: integer().notNull().default(0),
    version: integer().notNull().default(1),
    publishedAt: ts(),
    cancelledAt: ts(),
    cancelReason: text(),
    reminder24hAt: ts(),
    reminder2hAt: ts(),
    /** Проход «за 1 ч» — для игроков, выбравших напоминание за час (25.11.2026). */
    reminder1hAt: ts(),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    index('events_org_starts_idx').on(t.orgId, t.startsAt),
    uniqueIndex('events_series_starts_uq').on(t.seriesId, t.startsAt),
    index('events_status_starts_idx').on(t.status, t.startsAt),
    check('events_seats_ck', sql`${t.seatsTaken} >= 0 and ${t.seatsHeld} >= 0 and ${t.seatsTaken} + ${t.seatsHeld} <= ${t.capacity}`),
  ],
);

/** Действующая запись: ещё не отмечена или уже отмечено «пришёл / не пришёл» (отмечают и до начала — 22.10.2026).
    Место за игроком, запись видна ему и отменяется вместе с событием. */
export const HELD_BOOKING_STATUSES = ['active', 'attended', 'no_show'] as const;

export const bookings = pgTable(
  'bookings',
  {
    id: id(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seats: integer().notNull(),
    status: text({ enum: ['active', 'cancelled', 'no_show', 'attended'] }).notNull().default('active'),
    payStatus: text({ enum: ['pending', 'paid', 'subscription', 'refunded'] }).notNull().default('pending'),
    /** Сумма к оплате на момент записи: цена × места (копейки). */
    amountKop: integer().notNull().default(0),
    /** Абонемент, с которого списаны сессии (pay_status = subscription). */
    subscriptionId: uuid(),
    /** Откуда запись: сам, из листа ожидания, организатор. */
    source: text({ enum: ['self', 'waitlist', 'organizer'] }).notNull().default('self'),
    confirmedAt: ts(),
    createdAt: createdAt(),
    cancelledAt: ts(),
    cancelledBy: uuid().references(() => users.id),
    /** Напоминание о долге (неоплаченная начавшаяся тренировка) — отправлено, один раз (27.11.2026). */
    debtRemindedAt: ts(),
  },
  t => [
    uniqueIndex('bookings_one_active_uq').on(t.eventId, t.userId).where(sql`${t.status} = 'active'`),
    index('bookings_event_active_idx').on(t.eventId).where(sql`${t.status} = 'active'`),
    index('bookings_user_idx').on(t.userId, t.createdAt),
  ],
);

export const waitlistEntries = pgTable(
  'waitlist_entries',
  {
    id: id(),
    eventId: uuid()
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    seats: integer().notNull(),
    position: integer().notNull(),
    status: text({ enum: ['waiting', 'offered', 'accepted', 'expired', 'left'] }).notNull().default('waiting'),
    offerExpiresAt: ts(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    uniqueIndex('waitlist_one_live_uq').on(t.eventId, t.userId).where(sql`${t.status} in ('waiting', 'offered')`),
    index('waitlist_event_idx').on(t.eventId, t.position),
    index('waitlist_offer_expiry_idx').on(t.offerExpiresAt).where(sql`${t.status} = 'offered'`),
  ],
);

/* ---------- Этап 3: абонементы, оплаты, касса ---------- */

export const plans = pgTable(
  'plans',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    /** Название не вводится — следует из параметров («8 сессий», «Безлимит / месяц»). */
    name: text().notNull(),
    kind: text({ enum: ['sessions', 'unlimited'] }).notNull(),
    /** Сессий в пакете; для безлимита — null. */
    sessions: integer(),
    priceKop: integer().notNull(),
    /** Срок действия, дней; null — без срока (только пакет сессий). */
    validDays: integer(),
    status: text({ enum: ['sale', 'hidden', 'draft'] }).notNull().default('draft'),
    popular: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [index('plans_org_idx').on(t.orgId)],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planId: uuid()
      .notNull()
      .references(() => plans.id),
    /** Копия параметров плана на момент покупки: план потом может измениться. */
    name: text().notNull(),
    kind: text({ enum: ['sessions', 'unlimited'] }).notNull(),
    sessionsTotal: integer(),
    sessionsLeft: integer(),
    validDays: integer(),
    priceKop: integer().notNull(),
    /** pending — ждёт подтверждения оплаты; queued — оплачен, начнёт действовать, когда закончится текущий
        (решение 26.11.2026); active; expired — срок вышел; cancelled — возврат. */
    status: text({ enum: ['pending', 'queued', 'active', 'expired', 'cancelled'] }).notNull().default('pending'),
    startsAt: ts(),
    expiresAt: ts(),
    /** Когда отправлено «абонемент скоро закончится». */
    expiringNotifiedAt: ts(),
    /** Когда напомнить «осталась одна тренировка»: списание предпоследней + 2 ч (27.11.2026). Проход планировщика
        отправляет и обнуляет; сессию вернули — напоминание отменяется. */
    sessionsRemindAt: ts(),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    index('subscriptions_org_idx').on(t.orgId, t.status),
    index('subscriptions_user_idx').on(t.userId, t.status),
    check('subscriptions_left_ck', sql`${t.sessionsLeft} is null or ${t.sessionsLeft} >= 0`),
  ],
);

/** Списание и возврат сессий — только движениями (BACKEND_PLAN §4). */
export const subscriptionMovements = pgTable(
  'subscription_movements',
  {
    id: id(),
    subscriptionId: uuid()
      .notNull()
      .references(() => subscriptions.id, { onDelete: 'cascade' }),
    bookingId: uuid().references(() => bookings.id, { onDelete: 'set null' }),
    delta: integer().notNull(),
    reason: text({ enum: ['purchase', 'debit', 'return', 'adjust', 'expire', 'refund'] }).notNull(),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  t => [index('subscription_movements_sub_idx').on(t.subscriptionId, t.createdAt)],
);

/** balance — предоплата (26.11.2026): списание с оплаченной, но отменённой игроком записи. Денег не двигает — они уже
    в кассе с исходного платежа, поэтому прихода в кассе у такого платежа нет. */
export const PAYMENT_METHODS = ['cash', 'transfer', 'erip', 'card', 'balance'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const payments = pgTable(
  'payments',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    purpose: text({ enum: ['booking', 'subscription', 'credits'] }).notNull(),
    bookingId: uuid().references(() => bookings.id, { onDelete: 'set null' }),
    subscriptionId: uuid().references(() => subscriptions.id, { onDelete: 'set null' }),
    method: text({ enum: PAYMENT_METHODS }).notNull(),
    amountKop: integer().notNull(),
    /** created — онлайн-оплата начата (этап 5); pending — ждёт подтверждения организатором. */
    status: text({ enum: ['created', 'pending', 'succeeded', 'failed', 'refunded'] }).notNull(),
    /** Онлайн: токен checkout у провайдера. */
    providerRef: text(),
    /** Онлайн: uid транзакции у провайдера (для возврата и сверки). */
    providerUid: text(),
    /** Онлайн: ссылка на оплату, номер счёта ЕРИП и т. п. */
    providerData: jsonb().$type<{ redirectUrl?: string; eripAccount?: string; test?: boolean }>(),
    confirmedBy: uuid().references(() => users.id),
    confirmedAt: ts(),
    rejectReason: text(),
    refundedBy: uuid().references(() => users.id),
    refundedAt: ts(),
    /** Деньги нужно вернуть игроку: событие отменено организатором. Наличные и перевод — задача
        организатору («Вернуть»); онлайн — возвращается автоматически, метка остаётся, если bePaid отказал. */
    refundDueAt: ts(),
    /** Чек об оплате, который прикрепил игрок (обязателен при «оплатил через ЕРИП»): ключ приватного файла
        в хранилище (receipts/<userId>/…) и его тип. Отдаётся только организатору через API. */
    receiptKey: text(),
    receiptType: text(),
    createdAt: createdAt(),
    updatedAt: createdAt(),
  },
  t => [
    index('payments_org_status_idx').on(t.orgId, t.status, t.createdAt),
    index('payments_booking_idx').on(t.bookingId),
    index('payments_subscription_idx').on(t.subscriptionId),
    check('payments_amount_ck', sql`${t.amountKop} > 0`),
  ],
);

/** Чек, присланный боту (25.11.2026): игрок в приложении банка жмёт «Поделиться» → Telegram → бот. Хранится последний
    чек игрока; экран «Оплата через ЕРИП» подхватывает его сам, бот предлагает записи, за которые он. Файл — там же,
    где чеки из Mini App (receipts/<userId>/…). Чек ушёл в платёж — usedAt и платёж: экран оплаты по ним понимает,
   что бот уже отправил чек за эту запись (26.11.2026: чек из бота засчитывается без «Отправить чек»). */
export const botReceipts = pgTable('bot_receipts', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  receiptKey: text().notNull(),
  receiptType: text().notNull(),
  createdAt: createdAt(),
  usedAt: ts(),
  paymentId: uuid().references(() => payments.id, { onDelete: 'set null' }),
});

export const LEDGER_CATEGORIES = ['training_fee', 'subscription', 'rent', 'balls', 'referee', 'refund', 'other'] as const;
export type LedgerCategory = (typeof LEDGER_CATEGORIES)[number];

/** Касса: только дописывание. Исправление — сторно (reverses_id, сумма с обратным знаком). */
export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    kind: text({ enum: ['income', 'expense'] }).notNull(),
    category: text({ enum: LEDGER_CATEGORIES }).notNull(),
    /** Положительная; у сторно — отрицательная. */
    amountKop: integer().notNull(),
    method: text({ enum: PAYMENT_METHODS }),
    occurredAt: ts().notNull(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    eventId: uuid().references(() => events.id, { onDelete: 'set null' }),
    paymentId: uuid().references(() => payments.id, { onDelete: 'set null' }),
    reversesId: uuid(),
    comment: text().notNull().default(''),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  t => [
    index('ledger_org_occurred_idx').on(t.orgId, t.occurredAt),
    // Одна запись прихода на платёж и одно сторно на запись — повтор не задвоит кассу
    uniqueIndex('ledger_payment_uq').on(t.paymentId).where(sql`${t.reversesId} is null`),
    uniqueIndex('ledger_reverses_uq').on(t.reversesId),
  ],
);

/* ---------- Этап 4: credits, пакеты, бесплатный период ---------- */

/** Пакеты credits — данными, не в коде (BACKEND_PLAN §5.13). */
export const creditPackages = pgTable('credit_packages', {
  id: id(),
  credits: integer().notNull(),
  priceKop: integer().notNull(),
  currency: text().notNull().default('BYN'),
  badge: text(),
  featured: boolean().notNull().default(false),
  active: boolean().notNull().default(true),
  sort: integer().notNull().default(0),
});

/** Покупка пакета: счёт → оплата платформе → подтверждение админом. В кассу группы не входит. */
export const creditPurchases = pgTable(
  'credit_purchases',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    packageId: uuid()
      .notNull()
      .references(() => creditPackages.id),
    credits: integer().notNull(),
    priceKop: integer().notNull(),
    currency: text().notNull(),
    /** Номер счёта для назначения платежа: «VT-000042». */
    invoiceNumber: text().notNull(),
    status: text({ enum: ['pending', 'paid', 'cancelled'] }).notNull().default('pending'),
    requestedBy: uuid()
      .notNull()
      .references(() => users.id),
    decidedBy: uuid().references(() => users.id),
    decidedAt: ts(),
    comment: text(),
    createdAt: createdAt(),
  },
  t => [uniqueIndex('credit_purchases_invoice_uq').on(t.invoiceNumber), index('credit_purchases_status_idx').on(t.status, t.createdAt)],
);

export const creditOperations = pgTable(
  'credit_operations',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    /** spend — публикация события; refund — возврат при отмене; purchase — пакет; grant — бонус / начисление админом. */
    kind: text({ enum: ['spend', 'refund', 'purchase', 'grant'] }).notNull(),
    delta: integer().notNull(),
    eventId: uuid().references(() => events.id, { onDelete: 'set null' }),
    purchaseId: uuid().references(() => creditPurchases.id),
    comment: text().notNull().default(''),
    createdBy: uuid().references(() => users.id),
    createdAt: createdAt(),
  },
  t => [
    index('credit_operations_org_idx').on(t.orgId, t.createdAt),
    // Одно списание и один возврат на событие — повтор не задвоит
    uniqueIndex('credit_operations_spend_uq').on(t.eventId).where(sql`${t.kind} = 'spend'`),
    uniqueIndex('credit_operations_refund_uq').on(t.eventId).where(sql`${t.kind} = 'refund'`),
  ],
);

/* ---------- Этап 5: онлайн-оплата (bePaid: карта + ЕРИП) ---------- */

/** Мерчант организации: деньги игроков идут напрямую организатору (BACKEND_PLAN §5.9).
    Секретный ключ — только в зашифрованном виде (AES-256-GCM, ключ — MERCHANT_ENC_KEY). */
export const orgMerchants = pgTable('org_merchants', {
  orgId: uuid()
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  provider: text({ enum: ['bepaid'] }).notNull().default('bepaid'),
  shopId: text().notNull(),
  secretKeyEnc: text().notNull(),
  /** Публичный ключ магазина для проверки подписи webhook-ов (Content-Signature); null — только Basic. */
  publicKey: text(),
  /** Номер услуги ЕРИП; null — ЕРИП не подключён. */
  eripServiceNo: text(),
  testMode: boolean().notNull().default(true),
  status: text({ enum: ['active', 'disabled'] }).notNull().default('active'),
  connectedBy: uuid().references(() => users.id),
  connectedAt: createdAt(),
  updatedAt: createdAt(),
});

/** Webhook-и провайдера: уникальный external_id — повтор ничего не делает; payload — для аудита. */
export const paymentWebhooks = pgTable(
  'payment_webhooks',
  {
    id: id(),
    provider: text().notNull(),
    externalId: text().notNull(),
    orgId: uuid().references(() => organizations.id, { onDelete: 'set null' }),
    paymentId: uuid().references(() => payments.id, { onDelete: 'set null' }),
    payload: jsonb().$type<Record<string, unknown>>().notNull(),
    result: text(),
    receivedAt: createdAt(),
    processedAt: ts(),
  },
  t => [uniqueIndex('payment_webhooks_external_uq').on(t.provider, t.externalId)],
);

/* ---------- Этап 6: выгрузки и регулярные отчёты ---------- */

export const exportJobs = pgTable(
  'exports',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    requestedBy: uuid()
      .notNull()
      .references(() => users.id),
    type: text({ enum: ['finance', 'attendance', 'subs'] }).notNull(),
    period: text().notNull(),
    format: text({ enum: ['csv', 'xlsx'] }).notNull(),
    encoding: text({ enum: ['utf8', 'cp1251'] }).notNull().default('utf8'),
    columns: jsonb().$type<string[]>().notNull(),
    status: text({ enum: ['queued', 'ready', 'failed'] }).notNull().default('queued'),
    /** Ключ файла в хранилище. */
    fileKey: text(),
    fileName: text(),
    rows: integer(),
    error: text(),
    createdAt: createdAt(),
    finishedAt: ts(),
  },
  t => [index('exports_org_idx').on(t.orgId, t.createdAt)],
);

/** Регулярные отчёты: один запуск на организацию и период (повтор планировщика ничего не шлёт). */
export const reportRuns = pgTable(
  'report_runs',
  {
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    periodKey: text().notNull(),
    createdAt: createdAt(),
  },
  t => [primaryKey({ columns: [t.orgId, t.kind, t.periodKey] })],
);

/* ---------- Модерация каталога ---------- */

export const REPORT_REASONS = ['fake', 'scam', 'offensive', 'other'] as const;

/** Жалоба на группу из каталога (постмодерация, решение продукта 15.10.2026). Один открытый отчёт
    от человека на группу; решение админа — скрыть из каталога, заблокировать или отклонить. */
export const clubReports = pgTable(
  'club_reports',
  {
    id: id(),
    orgId: uuid()
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    reporterId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text({ enum: REPORT_REASONS }).notNull(),
    comment: text().notNull().default(''),
    status: text({ enum: ['open', 'resolved', 'dismissed'] }).notNull().default('open'),
    /** Чем закрыта: hidden — скрыта из каталога, blocked — заблокирована, dismissed — нарушения нет. */
    decision: text({ enum: ['hidden', 'blocked', 'dismissed'] }),
    decidedBy: uuid().references(() => users.id),
    decidedAt: ts(),
    createdAt: createdAt(),
  },
  t => [
    uniqueIndex('club_reports_open_uq').on(t.orgId, t.reporterId).where(sql`${t.status} = 'open'`),
    index('club_reports_status_idx').on(t.status, t.createdAt),
  ],
);

/* ---------- Поддержка ---------- */

/** Статус обращения: new — ждёт первого ответа (или пользователь написал после «решено»),
    in_progress — поддержка ответила, resolved — решено (новое сообщение пользователя вернёт в new). */
export const SUPPORT_STATUSES = ['new', 'in_progress', 'resolved'] as const;
/** Через какого бота идёт переписка: main — основной, support — бот поддержки (SUPPORT_BOT_TOKEN). */
export const SUPPORT_BOTS = ['main', 'support'] as const;

/** Обращение в поддержку: одна переписка на пользователя на всё время. Пишут боту в личку,
    отвечают из админки (раздел «Поддержка»). */
export const supportThreads = pgTable(
  'support_threads',
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text({ enum: SUPPORT_STATUSES }).notNull().default('new'),
    /** Бот, которому пользователь писал последним, — через него уходят ответы. */
    bot: text({ enum: SUPPORT_BOTS }).notNull().default('main'),
    /** Откуда открыли поддержку последний раз: /start support_<source>. */
    source: text(),
    /** Последнее сообщение пользователя и последний ответ поддержки: ждёт ответа — lastUserAt > lastReplyAt. */
    lastUserAt: ts(),
    lastReplyAt: ts(),
    resolvedAt: ts(),
    resolvedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  t => [uniqueIndex('support_threads_user_uq').on(t.userId), index('support_threads_status_idx').on(t.status, t.lastUserAt)],
);

/** Вложение сообщения поддержки: файл лежит в Telegram (file_id бота), админка получает его через API. */
export interface SupportAttachment {
  kind: 'photo' | 'document' | 'video' | 'audio' | 'voice' | 'video_note' | 'animation' | 'sticker';
  fileId: string;
  name: string | null;
  mime: string | null;
  size: number | null;
}

/** Сообщение переписки: user — от пользователя (бот), agent — ответ поддержки (уходит пользователю),
    note — внутренняя заметка (пользователю не уходит). */
export const supportMessages = pgTable(
  'support_messages',
  {
    id: id(),
    threadId: uuid()
      .notNull()
      .references(() => supportThreads.id, { onDelete: 'cascade' }),
    kind: text({ enum: ['user', 'agent', 'note'] }).notNull(),
    /** Бот, через которого пришло или ушло сообщение: file_id вложения действует только у него. */
    bot: text({ enum: SUPPORT_BOTS }).notNull().default('main'),
    /** Админ — автор ответа или заметки. */
    authorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    text: text().notNull().default(''),
    attachment: jsonb().$type<SupportAttachment | null>(),
    /** Откуда открыли поддержку перед этим сообщением (только user). */
    source: text(),
    tgMessageId: integer(),
    /** Ответ не доставлен: причина (бот заблокирован, ошибка Telegram). */
    error: text(),
    createdAt: createdAt(),
  },
  t => [index('support_messages_thread_idx').on(t.threadId, t.createdAt)],
);

/* ---------- «Что нового» ---------- */

/** Пункт списка изменений: new — новое, improved — улучшили, fixed — исправили. */
export interface ReleaseNote {
  kind: 'new' | 'improved' | 'fixed';
  /** Заголовок пункта — одной фразой, человеческим языком. */
  title: string;
  /** Пояснение под заголовком (необязательно). */
  text?: string;
  /** Подпункты (необязательно). */
  points?: string[];
}

/** Выкатка в прод со списком изменений для организаторов («Что нового» в кабинете).
    Пишет CI после деплоя (scripts/changelog → node dist/changelog.cli.js publish); sha — выкаченный коммит. */
export const releases = pgTable(
  'releases',
  {
    id: id(),
    sha: text().notNull(),
    /** Номер версии для людей: «0.2.0» (тег v0.2.0). Нет — выкатка без номера. */
    version: text(),
    /** Прошлая выкатка: изменения — коммиты prevSha..sha. */
    prevSha: text(),
    notes: jsonb().$type<ReleaseNote[]>().notNull(),
    publishedAt: ts().notNull().defaultNow(),
  },
  t => [uniqueIndex('releases_sha_uq').on(t.sha), index('releases_published_idx').on(t.publishedAt)],
);
