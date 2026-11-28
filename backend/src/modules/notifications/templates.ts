/* Тексты уведомлений — шаблонами: ключ + параметры (BACKEND_PLAN §2, §6). Сейчас только RU.
   Один шаблон даёт заголовок для ленты и текст для бота (HTML Telegram). */

export type TemplateParams = Record<string, string | number | null | undefined>;

interface Template {
  /** Строка ленты в кабинете / Mini App. */
  title: (p: TemplateParams) => string;
  /** Сообщение бота (HTML). */
  text: (p: TemplateParams) => string;
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const ru: Record<string, Template> = {
  'member.requested': {
    title: p => `${p.player} хочет вступить в группу`,
    text: p => `Заявка в <b>${esc(p.org)}</b>: ${esc(p.player)}${p.username ? ` (@${esc(p.username)})` : ''} хочет вступить в группу.`,
  },
  'member.approved': {
    title: p => `Заявка в «${p.org}» принята`,
    text: p => `Вас приняли в <b>${esc(p.org)}</b>. Расписание и запись — в приложении.`,
  },
  'member.declined': {
    title: p => `Заявка в «${p.org}» отклонена`,
    text: p => `Организатор <b>${esc(p.org)}</b> отклонил заявку.`,
  },
  'member.joined': {
    title: p => `${p.player} вступил(а) в группу`,
    text: p => `${esc(p.player)} теперь в <b>${esc(p.org)}</b>${p.via === 'invite' ? ' (по приглашению)' : ''}.`,
  },
  'booking.created': {
    title: p => `${p.player} записался(-ась) на «${p.event}»${Number(p.seats) > 1 ? ` · ${p.seats} места` : ''}`,
    text: p => `${esc(p.player)} записался(-ась) на <b>${esc(p.event)}</b> (${esc(p.when)})${Number(p.seats) > 1 ? `, мест: ${esc(p.seats)}` : ''}${p.source === 'waitlist' ? ' — из листа ожидания' : ''}.`,
  },
  'booking.cancelled': {
    title: p => `${p.player} отменил(а) запись на «${p.event}»`,
    text: p => `${esc(p.player)} отменил(а) запись на <b>${esc(p.event)}</b> (${esc(p.when)}).`,
  },
  'booking.cancelled_by_organizer': {
    title: p => `Организатор отменил вашу запись на «${p.event}»`,
    text: p => `Организатор отменил вашу запись на <b>${esc(p.event)}</b> (${esc(p.when)}).`,
  },
  'waitlist.offered': {
    title: p => `Освободилось место: «${p.event}» — подтвердите до ${p.until}`,
    text: p => `Освободилось место на <b>${esc(p.event)}</b> (${esc(p.when)}). Место держится за вами до ${esc(p.until)}.`,
  },
  'waitlist.expired': {
    title: p => `Время на подтверждение места в «${p.event}» вышло`,
    text: p => `Время на подтверждение места на <b>${esc(p.event)}</b> вышло — место ушло следующему в очереди.`,
  },
  'event.cancelled': {
    title: p => `Тренировка «${p.event}» отменена`,
    text: p => `Организатор отменил <b>${esc(p.event)}</b> (${esc(p.when)})${p.reason ? `: ${esc(p.reason)}` : ''}.`,
  },
  'event.changed': {
    // Две строки: что случилось и новое время (лента сохраняет перенос)
    title: p => `Изменилось расписание у тренировки «${p.event}».\n${p.when}`,
    text: p => `Изменения в <b>${esc(p.event)}</b>: теперь ${esc(p.when)}${p.venue ? `, ${esc(p.venue)}` : ''}.`,
  },
  'event.published': {
    title: p => `Новая тренировка: «${p.event}», ${p.when}`,
    text: p => `В <b>${esc(p.org)}</b> новая тренировка: <b>${esc(p.event)}</b> — ${esc(p.when)}${p.venue ? `, ${esc(p.venue)}` : ''}. Записаться — в приложении.`,
  },
  'series.published': {
    title: p => `Новое расписание: «${p.event}» ${p.days} в ${p.time}`,
    text: p => `В <b>${esc(p.org)}</b> новое расписание: <b>${esc(p.event)}</b> ${esc(p.days)} в ${esc(p.time)}${p.venue ? `, ${esc(p.venue)}` : ''}. Первая — ${esc(p.when)}. Записаться — в приложении.`,
  },
  'event.reminder': {
    title: p => `${p.kind === '2h' ? 'Через 2 часа' : p.kind === '1h' ? 'Через час' : 'Завтра'} тренировка «${p.event}»\n${p.when}`,
    text: p =>
      `${p.kind === '2h' ? 'Через 2 часа' : p.kind === '1h' ? 'Через час' : 'Напоминание'}: <b>${esc(p.event)}</b> — ${esc(p.when)}${p.venue ? `, ${esc(p.venue)}` : ''}${Number(p.seats) > 1 ? `. Мест: ${esc(p.seats)}` : ''}.`,
  },
  'payment.pending': {
    title: p => `${p.player} отметил(а) оплату ${p.amount} · ${p.what}`,
    text: p => `${esc(p.player)} отметил(а) оплату <b>${esc(p.amount)}</b> (${p.method === 'cash' ? 'наличные' : 'перевод'}) — ${esc(p.what)}. Подтвердите, когда деньги придут.`,
  },
  'payment.confirmed': {
    title: p => `Оплата ${p.amount} подтверждена · ${p.what}`,
    text: p =>
      `Оплата <b>${esc(p.amount)}</b> подтверждена — ${esc(p.what)}.${p.purpose === 'subscription' ? (p.queued ? ' Абонемент начнёт действовать, когда закончится текущий.' : ' Абонемент активен.') : ''}`,
  },
  'payment.rejected': {
    title: p => `Оплата ${p.amount} не подтверждена · ${p.what}`,
    text: p => `Организатор не подтвердил оплату <b>${esc(p.amount)}</b> — ${esc(p.what)}${p.reason ? `: ${esc(p.reason)}` : ''}. Напишите организатору.`,
  },
  'payment.failed': {
    title: p => `Оплата ${p.amount} не прошла · ${p.what}`,
    text: p => `Оплата <b>${esc(p.amount)}</b> ${p.method === 'erip' ? 'через ЕРИП' : 'картой'} не прошла — ${esc(p.what)}. Попробуйте ещё раз или другим способом.`,
  },
  'payment.refunded': {
    title: p => `Возврат ${p.amount} · ${p.what}`,
    text: p => `Организатор оформил возврат <b>${esc(p.amount)}</b> — ${esc(p.what)}.`,
  },
  'subscription.expiring': {
    title: p => (p.reason === 'sessions' ? `В абонементе «${p.name}» осталась 1 сессия` : `Абонемент «${p.name}» закончится ${p.until}`),
    text: p =>
      p.reason === 'sessions'
        ? `В абонементе <b>${esc(p.name)}</b> в «${esc(p.org)}» осталась одна сессия.`
        : `Абонемент <b>${esc(p.name)}</b> в «${esc(p.org)}» закончится ${esc(p.until)}${p.left ? `, неиспользованных сессий: ${esc(p.left)}` : ''}.`,
  },
  'booking.debt': {
    title: p => `Не оплачена тренировка «${p.event}»`,
    text: p =>
      `Тренировка <b>${esc(p.event)}</b> (${esc(p.when)}) в «${esc(p.org)}» ещё не оплачена: <b>${esc(p.amount)}</b>. Оплатите в приложении — пока долг не закрыт, записаться на новые тренировки группы нельзя.`,
  },
  'subscription.activated': {
    title: p => `Начал действовать абонемент «${p.name}»`,
    text: p =>
      `Предыдущий абонемент закончился — в «${esc(p.org)}» начал действовать <b>${esc(p.name)}</b>${p.until ? `, до ${esc(p.until)}` : ''}${p.left ? `. Сессий: ${esc(p.left)}` : ''}.`,
  },
  'subscription.expired': {
    title: p => `Абонемент «${p.name}» закончился`,
    text: p => `Абонемент <b>${esc(p.name)}</b> в «${esc(p.org)}» закончился.`,
  },
  'credits.low': {
    title: p => `Осталось ${p.balance} credits`,
    text: p => `В «${esc(p.org)}» осталось <b>${esc(p.balance)} credits</b> — пополните баланс, чтобы публиковать события.`,
  },
  'series.drafted': {
    title: p => `${p.count} событий серии созданы черновиками — не хватило credits`,
    text: p => `В «${esc(p.org)}» не хватило credits: ${esc(p.count)} событий серии созданы черновиками. Пополните баланс и опубликуйте их.`,
  },
  'club.reported': {
    title: p => `Жалоба на «${p.org}»: ${p.reason}`,
    text: p => `На группу «${esc(p.org)}» (${esc(p.city)}) пожаловались: <b>${esc(p.reason)}</b>. Решение — в админке, раздел «Жалобы».`,
  },
  'support.waiting': {
    title: p => `Поддержка: ${p.name}${p.preview ? ` — ${p.preview}` : ''}`,
    text: p => `💬 Обращение в поддержку от <b>${esc(p.name)}</b>${p.username ? ` (@${esc(p.username)})` : ''}${p.preview ? `:\n${esc(p.preview)}` : ''}`,
  },
  'trial.requested': {
    title: p => `«${p.org}» запрашивает бесплатный период`,
    text: p => `«${esc(p.org)}» (${esc(p.city)}) запрашивает бесплатный период.`,
  },
  'trial.approved': {
    title: p => `Бесплатный период до ${p.until}`,
    text: p => `Бесплатный период для «${esc(p.org)}» одобрен до <b>${esc(p.until)}</b> — события публикуются без credits.`,
  },
  'trial.declined': {
    title: () => 'Бесплатный период не одобрен',
    text: p => `Запрос бесплатного периода для «${esc(p.org)}» не одобрен. Напишите в поддержку.`,
  },
  'trial.ended': {
    title: p => `Бесплатный период закончился · +${p.bonus} credits`,
    text: p => `Бесплатный период «${esc(p.org)}» закончился. Начислено <b>${esc(p.bonus)} credits</b> в подарок.`,
  },
  'credits.purchase_requested': {
    title: p => `Счёт ${p.invoice}: «${p.org}», ${p.credits} credits за ${p.amount}`,
    text: p => `Счёт <b>${esc(p.invoice)}</b>: «${esc(p.org)}» покупает ${esc(p.credits)} credits за ${esc(p.amount)}. Подтвердите после поступления денег.`,
  },
  'credits.purchased': {
    title: p => `Начислено ${p.credits} credits`,
    text: p => `Оплата счёта ${esc(p.invoice)} получена — на баланс «${esc(p.org)}» начислено <b>${esc(p.credits)} credits</b>.`,
  },
  'export.ready': {
    title: p => `Выгрузка готова: ${p.file}`,
    text: p => `Выгрузка <b>${esc(p.file)}</b> готова (${esc(p.rows)} строк) — скачайте в кабинете, раздел «Отчёты».`,
  },
  'event.summary': {
    title: p => `Итог «${p.event}»: ${p.taken}/${p.capacity} мест${Number(p.unpaid) ? `, не оплачено ${p.unpaid}` : ''}`,
    text: p =>
      `Итог <b>${esc(p.event)}</b> (${esc(p.when)}): ${esc(p.taken)}/${esc(p.capacity)} мест, оплачено ${esc(p.paid)}` +
      `${Number(p.unpaid) ? `, не оплачено ${esc(p.unpaid)} на ${esc(p.debt)}` : ''}. Отметьте неявки в составе события.`,
  },
  'report.weekly': {
    title: p => `Неделя ${p.range}: ${p.events} игр, касса ${p.net}`,
    text: p =>
      `Итоги недели ${esc(p.range)} в «${esc(p.org)}»: игр — ${esc(p.events)}, записей — ${esc(p.bookings)}` +
      `${p.fill ? `, заполняемость ${esc(p.fill)}%` : ''}. Поступления ${esc(p.income)}, расходы ${esc(p.expense)}, итого <b>${esc(p.net)}</b>.`,
  },
};

export const TEMPLATES = { ru };

export function render(template: string, params: TemplateParams, locale = 'ru') {
  const t = (TEMPLATES as Record<string, Record<string, Template>>)[locale]?.[template] ?? ru[template];
  if (!t) return { title: template, text: esc(template) };
  return { title: t.title(params), text: t.text(params) };
}

/** Категории уведомлений — по ним человек отключает доставку в бот. */
export const CATEGORIES = ['members', 'events', 'bookings', 'payments', 'subscriptions', 'billing', 'reports'] as const;
export type Category = (typeof CATEGORIES)[number];
