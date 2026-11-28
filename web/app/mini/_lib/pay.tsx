'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useActionSheet, useConfirm, useToast, type ActionSheetItem } from '@volley/design-system';
import { errorText, isApiError } from '../../_lib/api/client';
import { brKop } from '../../_lib/api/format';
import { payReturnRoute, useGroupPayMethods, usePayBookingOnline, type Checkout, type OnlineMethod } from '../../_lib/api/online';
import { useMarkPaid, usePayFromCredit, usePlayerGroups } from '../../_lib/api/player';
import { eripPayRoute } from '../routes';
import { openExternal } from './telegram';

/** Способы оплаты группы для игрока: по orgId находим slug группы и её публичные правила. */
export function useOrgPayMethods(orgId: string | undefined) {
  const slug = usePlayerGroups().groups.find(g => g.id === orgId)?.slug;
  const q = useGroupPayMethods(slug);
  const known = !!q.data;
  const all = new Set(q.data?.rules.paymentMethods ?? []);
  // Пока правила не загрузились — офлайн-способы показываем (сервер всё равно проверит)
  return { known, card: q.card, erip: q.erip, eripDetails: q.eripDetails, online: q.online, cash: !known || all.has('cash'), transfer: !known || all.has('transfer') };
}

/** После создания онлайн-платежа (карта): открыть страницу оплаты (в Telegram — во внешнем браузере);
 *  экран оплаты ждёт результат провайдера. */
export function useAfterCheckout() {
  const router = useRouter();
  return (c: Checkout) => {
    openExternal(c.redirectUrl);
    router.push(payReturnRoute(c.id));
  };
}

/** «Оплатить тренировку»: шторка способов, которые включил организатор (один способ с экраном — сразу на экран) (решение продукта 22.10.2026 — способ
 *  выбирают при оплате, а не при записи). Картой онлайн — страница bePaid; ЕРИП — экран с реквизитами ЕРИП
 *  организации; наличными или переводом — игрок отмечает, что уже отдал деньги → POST /bookings/:id/payments
 *  (ждёт подтверждения организатора). */
export function usePayFlow(orgId: string | undefined) {
  const sheet = useActionSheet();
  const toast = useToast();
  const mark = useMarkPaid();
  const online = usePayBookingOnline();
  const after = useAfterCheckout();
  const m = useOrgPayMethods(orgId);
  const qc = useQueryClient();
  const router = useRouter();
  const confirm = useConfirm();
  const fromCredit = usePayFromCredit();
  /** creditKop — предоплата игрока в группе (event.myCreditKop): есть — сначала «Тренировка уже оплачена · Подтвердить». */
  const flow = (b: { bookingId: string; eventId?: string; dueKop: number; title: string; creditKop?: number }): void => {
    if (b.creditKop && b.creditKop > 0) return void applyCredit(b);
    choose(b);
  };
  // Предоплата (26.11.2026): игрок оплатил и отменил запись — оплата сохранилась. Показываем её только здесь, при оплате
  const applyCredit = async (b: { bookingId: string; eventId?: string; dueKop: number; title: string; creditKop?: number }) => {
    const covers = b.creditKop! >= b.dueKop;
    const ok = await confirm({
      title: covers ? 'Тренировка уже оплачена' : 'Часть уже оплачена',
      description: covers
        ? 'Вы оплатили тренировку и отменили запись — оплата сохранилась. Подтвердите, и она засчитается за эту тренировку.'
        : `Вы оплатили тренировку и отменили запись — сохранилось ${brKop(b.creditKop!)}. Подтвердите, и останется доплатить ${brKop(b.dueKop - b.creditKop!)}.`,
      confirmLabel: 'Подтвердить',
      cancelLabel: 'Не сейчас',
    });
    if (!ok) return;
    fromCredit.mutate(
      { bookingId: b.bookingId, eventId: b.eventId },
      {
        onSuccess: r => {
          if (r.dueKop > 0) return choose({ ...b, dueKop: r.dueKop });
          toast('Тренировка оплачена ✓');
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
  };
  const choose = (b: { bookingId: string; eventId?: string; dueKop: number; title: string }) => {
    const fail = (e: unknown) => {
      toast(errorText(e), { tone: 'danger' });
      // Организатор только что выключил способ — перечитать способы оплаты группы
      if (isApiError(e, 409) && e.code === 'method_disabled') void qc.invalidateQueries({ queryKey: ['club'] });
    };
    const pay = (method: 'cash' | 'transfer') =>
      mark.mutate(
        { bookingId: b.bookingId, method, eventId: b.eventId },
        { onSuccess: () => toast(`Отметили оплату ${brKop(b.dueKop)} · организатор подтвердит`), onError: fail },
      );
    const payOnline = (method: OnlineMethod) => {
      if (online.isPending) return;
      online.mutate({ bookingId: b.bookingId, method, eventId: b.eventId }, { onSuccess: after, onError: fail });
    };
    const items: ActionSheetItem[] = [
      ...(m.card ? [{ icon: 'card' as const, label: 'Картой онлайн', sub: 'сразу', onSelect: () => payOnline('card') }] : []),
      ...(m.erip && orgId
        ? [
            {
              icon: 'building' as const,
              label: 'Через ЕРИП',
              sub: 'в приложении банка',
              onSelect: () => router.push(eripPayRoute({ org: orgId, amountKop: b.dueKop, title: b.title, booking: b.bookingId, event: b.eventId })),
            },
          ]
        : []),
      ...(m.cash ? [{ icon: 'wallet' as const, label: 'Наличными', sub: 'уже отдал', onSelect: () => pay('cash') }] : []),
      ...(m.transfer ? [{ icon: 'send' as const, label: 'Переводом', sub: 'уже перевёл', onSelect: () => pay('transfer') }] : []),
    ];
    // Один способ, и он ведёт на свой экран (карта → bePaid, ЕРИП → реквизиты) — выбирать нечего, идём сразу
    // (решение 25.11.2026). Единственные «Наличными» / «Переводом» — по-прежнему шторкой: строка сразу отмечает
    // «уже отдал», шторка здесь — подтверждение. Пока способы группы не загрузились — тоже шторка.
    const direct = m.known && items.length === 1 && (m.card || m.erip) ? items[0] : undefined;
    if (direct) return void direct.onSelect?.();
    sheet({ title: 'Как оплатить тренировку?', sub: `${b.title} · ${brKop(b.dueKop)}`, items });
  };
  return flow;
}
