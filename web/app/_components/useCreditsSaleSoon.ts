'use client';

import { useConfirm, useToast } from '@volley/design-system';
import { useCreditsSaleEnabled, useRequestTrial, type OrgAccess } from '../_lib/api/billing';
import { errorText } from '../_lib/api/client';
import { supportLink } from '../_lib/support';
import { CABINET_ROUTES } from '../cabinet/routes';
import { openExternal } from '../mini/_lib/telegram';

interface SaleSoonContext {
  /** Доступ организации (GET /orgs/:id/billing → access): от него зависит, куда вести. */
  access?: OrgAccess;
  /** Запросить бесплатный период может только владелец. */
  isOwner?: boolean;
}

/** «Купить credits», пока продажа закрыта (CREDITS_SALE_ENABLED=false, решение 21.10.2026): окно «покупка
 *  появится позже» и путь к доступу — бесплатный период от админа платформы. Владелец в кабинете запрашивает
 *  его прямо из окна; в Mini App — переход в веб-кабинет; период уже запрошен или использован — поддержка.
 *  Вернёт false, если продажа открыта (вызывающий открывает покупку сам), иначе true. */
export function useCreditsSaleSoon(orgId: string | undefined, where: 'cabinet' | 'mini' = 'cabinet') {
  const confirm = useConfirm();
  const toast = useToast();
  const saleEnabled = useCreditsSaleEnabled();
  const request = useRequestTrial(orgId);

  return ({ access, isOwner = false }: SaleSoonContext = {}): boolean => {
    if (saleEnabled) return false;
    const canTrial = !!access?.canRequestTrial && access.kind !== 'requested';
    const action: 'request' | 'cabinet' | 'support' = !canTrial ? 'support' : where === 'mini' ? 'cabinet' : isOwner ? 'request' : 'support';
    const description =
      access?.kind === 'requested'
        ? 'Сейчас купить credits нельзя. Запрос на бесплатный период уже у администратора — сообщим в Telegram, когда его одобрят.'
        : !canTrial
          ? 'Сейчас купить credits нельзя. Бесплатный период уже использован — напишите в поддержку, поможем с доступом.'
          : action === 'cabinet'
            ? 'Сейчас купить credits нельзя. Запросите бесплатный период в веб-кабинете — срок назначит администратор платформы.'
            : action === 'request'
              ? 'Сейчас купить credits нельзя. Запросите бесплатный период — срок назначит администратор платформы.'
              : 'Сейчас купить credits нельзя. Попросите владельца группы запросить бесплатный период.';
    const confirmLabel = action === 'request' ? 'Запросить бесплатный период' : action === 'cabinet' ? 'Открыть кабинет' : 'Написать в поддержку';

    void confirm({ title: 'Покупка credits появится позже', description, confirmLabel, cancelLabel: 'Понятно' }).then(ok => {
      if (!ok) return;
      if (action === 'request')
        request.mutate(undefined, {
          onSuccess: () => toast('Запрос на бесплатный период отправлен'),
          onError: e => toast(errorText(e), { tone: 'danger' }),
        });
      else if (action === 'cabinet') openExternal(`${window.location.origin}${CABINET_ROUTES.billing}`);
      else openExternal(supportLink(where === 'mini' ? 'mini' : 'site'));
    });
    return true;
  };
}
