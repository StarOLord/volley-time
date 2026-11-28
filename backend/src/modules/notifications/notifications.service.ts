import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, type SQL } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db, type Tx } from '../../db/db';
import { notificationDeliveries, notifications, reminderOf, users, type NotificationAction, type NotificationSettings, type ReminderLead } from '../../db/schema';
import { signPayload } from '../../shared/tokens';
import { QUEUES, QueueService } from '../queue/queue.service';
import { TelegramService, type OutgoingMessage } from '../telegram/telegram.service';
import { render, type Category, type TemplateParams } from './templates';

export interface NewNotification {
  userId: string;
  orgId: string | null;
  audience: 'player' | 'organizer';
  category: Category;
  template: string;
  params: TemplateParams;
  action?: NotificationAction | null;
  /** Слать ли в бот (кроме настроек самого человека). Лента — всегда. */
  telegram: boolean;
}

/* Каждое уведомление — строка ленты + доставка в бот, если человек не отключил категорию
   и не заблокировал бота (BACKEND_PLAN §5.11). Отправка — только через очередь. */
@Injectable()
export class NotificationsService {
  private readonly log = new Logger('Notifications');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly queues: QueueService,
    private readonly telegram: TelegramService,
  ) {}

  /** Создать уведомления в транзакции. Возвращает id тех, что надо отправить в бот — `enqueue` после коммита. */
  async create(tx: Tx, items: NewNotification[]): Promise<string[]> {
    if (!items.length) return [];
    const rows = await tx
      .insert(notifications)
      .values(items.map(n => ({ userId: n.userId, orgId: n.orgId, audience: n.audience, category: n.category, template: n.template, params: n.params, action: n.action ?? null })))
      .returning({ id: notifications.id });
    const toSend = rows.filter((_, i) => items[i].telegram).map(r => r.id);
    if (toSend.length) {
      await tx.insert(notificationDeliveries).values(toSend.map(notificationId => ({ notificationId, channel: 'telegram' as const, status: 'queued' as const })));
    }
    return toSend;
  }

  async enqueue(ids: string[]) {
    await Promise.all(ids.map(notificationId => this.queues.add(QUEUES.notificationsSend, { notificationId }, { jobId: `n-${notificationId}` })));
  }

  /** Обработчик очереди: отрендерить шаблон и отправить в бот. */
  async deliver(notificationId: string): Promise<'sent' | 'skipped' | 'failed'> {
    const [row] = await this.db
      .select({ n: notifications, u: users })
      .from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .where(eq(notifications.id, notificationId));
    if (!row) return 'skipped';
    const { n, u } = row;
    const setDelivery = (patch: Partial<typeof notificationDeliveries.$inferInsert>) =>
      this.db
        .update(notificationDeliveries)
        .set(patch)
        .where(and(eq(notificationDeliveries.notificationId, n.id), eq(notificationDeliveries.status, 'queued')));

    const settings = u.notificationSettings as NotificationSettings;
    // «Освободилось место» — всегда: место держится ограниченное время, игрок должен успеть ответить
    const disabled =
      (n.template !== 'waitlist.offered' && settings.telegram?.[n.category] === false) ||
      (n.template === 'event.reminder' && !reminderOf(settings).on);
    if (u.botBlockedAt || disabled) {
      await setDelivery({ status: 'skipped', error: u.botBlockedAt ? 'bot_blocked' : 'disabled' });
      return 'skipped';
    }

    const { text } = render(n.template, n.params as TemplateParams, u.locale);
    const res = await this.telegram.send({ chatId: u.tgId, text, buttons: this.buttons(n.id, n.action) });
    if (res.ok) {
      await setDelivery({ status: this.telegram.dryRun ? 'skipped' : 'sent', tgMessageId: res.messageId || null, sentAt: new Date(), error: this.telegram.dryRun ? 'dry_run' : null });
      return 'sent';
    }
    if (res.blocked) {
      // Ответ 403 bot was blocked → дальше только лента
      await this.db.update(users).set({ botBlockedAt: new Date() }).where(eq(users.id, u.id));
      await setDelivery({ status: 'failed', error: res.error });
      return 'failed';
    }
    if (res.retry) throw new Error(`telegram: ${res.error}`);
    await setDelivery({ status: 'failed', error: res.error });
    this.log.warn(`delivery ${n.id} failed: ${res.error}`);
    return 'failed';
  }

  /** Кнопки бота по действию уведомления. callback: «a|<notificationId>|<op>» + подпись. */
  buttons(notificationId: string, action: NotificationAction | null): OutgoingMessage['buttons'] {
    const cb = (op: string) => signPayload(`a|${notificationId}|${op}`, this.config.APP_SECRET);
    switch (action?.kind) {
      case 'member.request':
        return [[{ text: 'Принять заявку', callback: cb('approve') }, { text: 'Отклонить', callback: cb('decline') }]];
      case 'booking.reminder':
        return [[{ text: 'Подтверждаю', callback: cb('confirm') }, { text: 'Не смогу', callback: cb('cancel') }]];
      case 'waitlist.offer':
        return [[{ text: 'Хочу войти', callback: cb('accept') }, { text: 'Пас', callback: cb('pass') }]];
      case 'payment.pending':
        return [[{ text: 'Подтвердить', callback: cb('confirm') }, { text: 'Отклонить', callback: cb('reject') }]];
      case 'open.club':
        return [[{ text: 'Открыть группу', url: `https://t.me/${this.config.TELEGRAM_BOT_USERNAME}/app?startapp=${action.slug}` }]];
      case 'admin.support':
        // Telegram не принимает http-ссылки в кнопках (локально APP_URL — localhost)
        if (!this.config.APP_URL.startsWith('https://')) return undefined;
        return [[{ text: 'Ответить в админке', url: `${this.config.APP_URL}/admin/support/${action.threadId}` }]];
      default:
        return undefined;
    }
  }

  /* ---------- Лента ---------- */

  async feed(userId: string, q: { audience?: 'player' | 'organizer'; cat?: string; orgId?: string; before?: string; limit: number }) {
    const where: SQL[] = [eq(notifications.userId, userId)];
    if (q.audience) where.push(eq(notifications.audience, q.audience));
    if (q.cat) where.push(eq(notifications.category, q.cat));
    if (q.orgId) where.push(eq(notifications.orgId, q.orgId));
    if (q.before) where.push(lt(notifications.createdAt, new Date(q.before)));
    const rows = await this.db
      .select()
      .from(notifications)
      .where(and(...where))
      // Уведомления одного прохода outbox имеют один created_at — порядок по uuid v7
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(q.limit);
    const [u] = await this.db.select({ locale: users.locale }).from(users).where(eq(users.id, userId));
    const unread = await this.db.$count(notifications, and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return {
      items: rows.map(n => ({
        id: n.id,
        orgId: n.orgId,
        audience: n.audience,
        category: n.category,
        template: n.template,
        params: n.params,
        title: render(n.template, n.params as TemplateParams, u?.locale).title,
        action: n.action,
        read: !!n.readAt,
        createdAt: n.createdAt.toISOString(),
      })),
      unread,
      nextBefore: rows.length === q.limit ? rows[rows.length - 1].createdAt.toISOString() : null,
    };
  }

  async markRead(userId: string, ids?: string[]) {
    const where = [eq(notifications.userId, userId), isNull(notifications.readAt)];
    if (ids?.length) where.push(inArray(notifications.id, ids));
    await this.db.update(notifications).set({ readAt: new Date() }).where(and(...where));
  }

  async settings(userId: string) {
    const [u] = await this.db.select({ s: users.notificationSettings, blocked: users.botBlockedAt }).from(users).where(eq(users.id, userId));
    const s = (u?.s as NotificationSettings) ?? {};
    return { telegram: s.telegram ?? {}, reminders: reminderOf(s), botBlocked: !!u?.blocked };
  }

  async updateSettings(userId: string, patch: { telegram?: NotificationSettings['telegram']; reminders?: { on?: boolean; lead?: ReminderLead } }) {
    const current = await this.settings(userId);
    const next: NotificationSettings = { telegram: { ...current.telegram, ...patch.telegram }, reminders: { ...current.reminders, ...patch.reminders } };
    await this.db.update(users).set({ notificationSettings: next, updatedAt: new Date() }).where(eq(users.id, userId));
    return this.settings(userId);
  }
}
