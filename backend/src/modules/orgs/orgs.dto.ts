import { createZodDto } from '../../shared/dto';
import { z } from 'zod';

export const NAME_MAX = 60;

const timezone = z.string().refine(tz => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Неизвестный часовой пояс');

export class CreateOrgDto extends createZodDto(
  z.object({
    name: z.string().trim().min(1, 'Введите название').max(NAME_MAX, `Не длиннее ${NAME_MAX} символов`),
    city: z.string().trim().min(1, 'Укажите город'),
    description: z.string().trim().max(2000).default(''),
    /** С устройства; нет — Минск. */
    timezone: timezone.default('Europe/Minsk'),
  }),
) {}

export class UpdateOrgDto extends createZodDto(
  z
    .object({
      name: z.string().trim().min(1).max(NAME_MAX),
      city: z.string().trim().min(1),
      district: z.string().trim().max(80).nullable(),
      description: z.string().trim().max(2000),
      timezone,
      /** Ключ из POST /orgs/:id/logo/upload-url; null — убрать логотип. */
      logoKey: z.string().max(300).nullable(),
    })
    .partial(),
) {}

export const OrgSettingsSchema = z.object({
  subscriptionsEnabled: z.boolean(),
  maxSeatsPerPlayer: z.number().int().min(1).max(10),
  cancelCutoffMin: z.number().int().min(0).max(7 * 24 * 60),
  paymentMethods: z.object({ cash: z.boolean(), transfer: z.boolean(), erip: z.boolean(), card: z.boolean() }),
  transferDetails: z.string().max(1000),
  erip: z
    .object({
      link: z.string().trim().max(2000).nullable().describe('Платёжная ссылка ЕРИП (pay.raschet.by) или текст QR-кода'),
      account: z.string().trim().max(40).describe('Лицевой счёт; пусто — берётся из ссылки'),
      path: z.string().trim().max(500).describe('Путь в дереве ЕРИП, по строке на шаг'),
    })
    .describe('Свой ЕРИП организации: игрок платит по этим реквизитам, организатор подтверждает'),
  notifyOrganizers: z.object({ telegram: z.boolean() }),
  notify: z
    .object({
      newEvent: z.boolean().describe('Игрокам: опубликована новая тренировка или серия'),
      reminder2h: z.boolean().describe('Игрокам: напоминание за 2 ч до начала'),
      memberJoined: z.boolean().describe('Организаторам: игрок вступил в группу'),
      eventSummary: z.boolean().describe('Организаторам: итог тренировки'),
      weeklyReport: z.boolean().describe('Организаторам: еженедельный отчёт'),
      subLastSession: z.boolean().describe('Игрокам: в абонементе осталась одна тренировка, следующего нет (через 2 ч после списания предпоследней)'),
      debtReminder: z.boolean().describe('Игрокам: тренировка не оплачена (через сутки после начала, один раз)'),
    })
    .describe('Уведомления в бот, которые группа включает и выключает; выключенное остаётся в ленте'),
});
export class OrgSettingsDto extends createZodDto(OrgSettingsSchema) {}
export class UpdateOrgSettingsDto extends createZodDto(OrgSettingsSchema.extend({ notify: OrgSettingsSchema.shape.notify.partial() }).partial()) {}

export const PrivacySchema = z.object({
  /** Группа в общем каталоге; false — страница открывается только по прямой ссылке. */
  listed: z.boolean(),
  /** open — вступают сразу; approval — заявка, организатор принимает. */
  joinMode: z.enum(['open', 'approval']),
});
export class PrivacyDto extends createZodDto(PrivacySchema) {}
export class UpdatePrivacyDto extends createZodDto(PrivacySchema.partial()) {}

export class LogoUploadDto extends createZodDto(
  z.object({ contentType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) }),
) {}
export class LogoUploadResponseDto extends createZodDto(
  z.object({ key: z.string(), url: z.string(), expiresIn: z.number() }),
) {}

export class TransferOrgDto extends createZodDto(z.object({ userId: z.string().uuid() })) {}
export class DeleteOrgDto extends createZodDto(
  z.object({ confirmSlug: z.string().describe('Подтверждение: короткая ссылка организации') }),
) {}

export const OrgSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  sport: z.string(),
  city: z.string(),
  district: z.string().nullable(),
  description: z.string(),
  timezone: z.string(),
  currency: z.string(),
  logoUrl: z.string().nullable(),
  listed: z.boolean(),
  joinMode: z.enum(['open', 'approval']),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
  /** Роль текущего пользователя. */
  role: z.enum(['owner', 'organizer', 'player', 'guest']),
  access: z.object({
    kind: z.enum(['credits', 'none', 'requested', 'trial']),
    trialUntil: z.string().nullable(),
    requestedAt: z.string().nullable(),
    credits: z.number().int(),
  }),
});
export class OrgDto extends createZodDto(OrgSchema) {}
