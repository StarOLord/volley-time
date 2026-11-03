'use client';

import { useRouter } from 'next/navigation';
import { useConfirm } from '@volley/design-system';
import { creditsShortage, useBillingEnabled, useCreditsSaleEnabled } from '../_lib/api/billing';
import { plural } from '../cabinet/cabinet.data';
import { CABINET_ROUTES } from '../cabinet/routes';
import { openExternal } from '../mini/_lib/telegram';

const creditsWord = (n: number) => plural(n, ['credit', 'credits', 'credits']);

/** Обработчик ошибки публикации или создания события: 402 credits_required → окно с балансом и переходом
 *  в «Credits & биллинг» (из Mini App — кабинет во внешнем браузере). Вернёт true, если ошибка обработана;
 *  остальные ошибки показывает вызывающий. Биллинг выключен — 402 не бывает, окно не показываем. */
export function useCreditsRequired(where: 'cabinet' | 'mini' = 'cabinet') {
  const confirm = useConfirm();
  const router = useRouter();
  const billingEnabled = useBillingEnabled();
  const saleEnabled = useCreditsSaleEnabled();
  return (e: unknown): boolean => {
    const s = billingEnabled ? creditsShortage(e) : null;
    if (!s) return false;
    const need = s.required > 1 ? `Для публикации нужно ${s.required} ${creditsWord(s.required)}` : 'Для публикации нужен 1 credit';
    void confirm({
      title: 'Не хватает credits',
      // Продажа закрыта — единственный путь к доступу: бесплатный период от админа
      description: `${need}, на балансе — ${s.balance}. ${saleEnabled ? 'Купите пакет или запросите' : 'Запросите'} бесплатный период в разделе «Credits & биллинг»${
        where === 'mini' ? ' веб-кабинета' : ''
      }.`,
      confirmLabel: where === 'mini' ? 'Открыть кабинет' : 'Credits & биллинг',
      cancelLabel: 'Позже',
    }).then(ok => {
      if (!ok) return;
      if (where === 'mini') openExternal(`${window.location.origin}${CABINET_ROUTES.billing}`);
      else router.push(CABINET_ROUTES.billing);
    });
    return true;
  };
}
