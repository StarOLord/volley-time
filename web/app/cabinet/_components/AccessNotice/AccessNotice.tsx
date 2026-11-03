'use client';

import { Button, Notice, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { useBilling, useBillingEnabled, useRequestTrial } from '../../../_lib/api/billing';
import { plural } from '../../cabinet.data';
import { useCabinetOrgs, useCurrentOrgId } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';

const creditsWord = (n: number) => plural(n, ['credit', 'credits', 'credits']);

interface AccessNoticeProps {
  /** Страница «Credits & биллинг»: без кнопки «Пополнить» (покупка тут же);
   *  бесплатный период предлагается и группе, которая уже платит credits. */
  onBilling?: boolean;
  className?: string;
}

/** Баннер доступа организации (GET /orgs/:id/billing → access):
 *  none — бесплатный период не запрошен (владельцу — кнопка «Запросить»);
 *  requested — ждём решения админа; trial — баннера нет (дни — в плитке сайдбара);
 *  credits — только когда баланс ≤ порога «мало credits». Иначе ничего.
 *  Биллинг на платформе выключен (запуск бесплатно) — баннера нет. */
export function AccessNotice({ onBilling = false, className }: AccessNoticeProps) {
  const orgId = useCurrentOrgId();
  const isOwner = useCabinetOrgs().current?.role === 'owner';
  const billing = useBilling(orgId).data;
  const request = useRequestTrial(orgId);
  const toast = useToast();
  const billingEnabled = useBillingEnabled();
  if (!billing || !billingEnabled) return null;
  const { access, balance, lowThreshold } = billing;

  // Идущий период не показываем: дни видны в плитке сайдбара, в биллинге — карточка баланса.
  if (access.kind === 'trial') return null;
  if (access.kind === 'requested') {
    return (
      <Notice tone="cool" icon="clock" title="Запрос на бесплатный период отправлен" className={className}>
        Проверим организацию и включим период — сообщим в Telegram и в уведомлениях кабинета.
      </Notice>
    );
  }
  if (access.canRequestTrial && (access.kind === 'none' || (onBilling && access.kind === 'credits'))) {
    const ask = () =>
      request.mutate(undefined, {
        onSuccess: () => toast('Запрос на бесплатный период отправлен'),
        onError: e => toast(errorText(e), { tone: 'danger' }),
      });
    return (
      <Notice
        tone="amber"
        icon="gift"
        title="Бесплатный период"
        actions={
          isOwner ? (
            <Button size="sm" icon="send" onClick={ask} disabled={request.isPending}>
              Запросить
            </Button>
          ) : undefined
        }
        className={className}
      >
        {isOwner
          ? 'Сейчас Volley Time бесплатен: запросите период — после одобрения события публикуются без credits.'
          : 'Сейчас Volley Time бесплатен: попросите владельца группы запросить бесплатный период.'}
        {balance > 0 ? ` Пока на балансе ${balance} ${creditsWord(balance)}.` : ''}
      </Notice>
    );
  }
  if (!access.unlimited && balance <= lowThreshold && !onBilling) {
    return (
      <Notice
        tone={balance > 0 ? 'amber' : 'rose'}
        role="status"
        icon="card"
        title={balance > 0 ? `Осталось ${balance} ${creditsWord(balance)}` : 'Credits закончились'}
        actions={
          onBilling ? undefined : (
            <Button size="sm" variant="ink" href={CABINET_ROUTES.billing}>
              Пополнить
            </Button>
          )
        }
        className={className}
      >
        1 credit — одно опубликованное событие. {balance > 0 ? 'Пополните баланс заранее.' : 'Без credits событие не опубликовать.'}
      </Notice>
    );
  }
  return null;
}
