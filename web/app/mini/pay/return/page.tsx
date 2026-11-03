'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button, Caption, Card, Chip, EmptyState, IconButton, Numeral, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { usePaymentStatus, type PaymentStatus } from '../../../_lib/api/online';
import { Hint } from '../../_components/Hint/Hint';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { openExternal } from '../../_lib/telegram';
import { MINI_ROUTES } from '../../routes';
import styles from './PayReturn.module.css';

const WHAT: Record<PaymentStatus['purpose'], string> = { booking: 'запись', subscription: 'абонемент', credits: 'credits' };

/** Куда вернуться: запись — «Мои записи», абонемент — «Мои абонементы». */
const backOf = (p?: PaymentStatus) => (p?.purpose === 'subscription' ? MINI_ROUTES.subs : MINI_ROUTES.bookings);

/** Оплата картой / ЕРИП (/mini/pay/return?payment=<id>): сюда Mini App переходит после создания платежа и сюда же
 *  возвращает страница bePaid. GET /payments/:id опрашивается, пока платёж created (ждём webhook провайдера);
 *  ЕРИП — номер счёта для оплаты в банке. */
function PayReturn() {
  const toast = useToast();
  const id = useSearchParams().get('payment');
  const q = usePaymentStatus(id);
  const p = q.data;
  const back = backOf(p);

  const copy = (v: string) => {
    navigator.clipboard?.writeText(v).then(
      () => toast('Номер счёта скопирован'),
      () => toast('Не удалось скопировать — выделите номер вручную', { tone: 'danger' }),
    );
  };

  let body;
  if (!id || q.error) {
    const missing = !id || isApiError(q.error, 404);
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState
          icon="wallet"
          tone="rose"
          title={missing ? 'Платёж не найден' : 'Не удалось узнать статус оплаты'}
          description={missing ? 'Ссылка устарела или платёж принадлежит другому игроку.' : errorText(q.error)}
          actions={
            missing ? (
              <Button size="sm" href={MINI_ROUTES.bookings}>
                Мои записи
              </Button>
            ) : (
              <Button size="sm" onClick={() => void q.refetch()}>
                Повторить
              </Button>
            )
          }
        />
      </Card>
    );
  } else if (!p) {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState icon="clock" title="Проверяем оплату…" description="Узнаём статус платежа у платёжной системы." />
      </Card>
    );
  } else if (p.status === 'succeeded') {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState
          icon="check"
          tone="grass"
          title={`Оплачено · ${brKop(p.amountKop)}`}
          description={p.purpose === 'subscription' ? 'Абонемент активен — сессии спишутся при записи.' : 'Запись оплачена, организатор видит оплату в кассе.'}
          actions={
            <Button size="sm" href={back}>
              {p.purpose === 'subscription' ? 'Мои абонементы' : 'Мои записи'}
            </Button>
          }
        />
      </Card>
    );
  } else if (p.status === 'failed') {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState
          icon="close"
          tone="rose"
          title="Оплата не прошла"
          description={`Деньги не списаны. Попробуйте ещё раз${p.method === 'card' ? ' другой картой' : ''} или оплатите организатору наличными / переводом.`}
          actions={
            <Button size="sm" href={p.purpose === 'subscription' ? MINI_ROUTES.subsBuy : MINI_ROUTES.bookings}>
              Попробовать снова
            </Button>
          }
        />
      </Card>
    );
  } else if (p.status === 'refunded') {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState icon="wallet" tone="amber" title={`Возврат · ${brKop(p.amountKop)}`} description="Организатор вернул оплату — деньги придут на карту в срок банка." />
      </Card>
    );
  } else if (p.method === 'erip') {
    body = (
      <>
        <Card variant="paper" className={styles.card}>
          <Caption tone="mute">Номер счёта в ЕРИП</Caption>
          <div className={styles.account}>
            <Numeral as="div" size="xl">
              {p.eripAccount ?? '—'}
            </Numeral>
            {p.eripAccount ? <IconButton icon="copy" label="Скопировать номер счёта" onClick={() => copy(p.eripAccount!)} /> : null}
          </div>
          <p className={styles.text}>
            К оплате <b>{brKop(p.amountKop)}</b> · {WHAT[p.purpose]}. Оплатите в интернет-банке или кассе банка через ЕРИП: найдите
            услугу и введите номер счёта. Пошаговая инструкция — на странице оплаты.
          </p>
          {p.redirectUrl ? (
            <Button variant="ghost" size="sm" icon="link" onClick={() => openExternal(p.redirectUrl!)} className={styles.open}>
              Инструкция по оплате
            </Button>
          ) : null}
        </Card>
        <Hint icon="clock" className={styles.hint}>
          Статус обновится сам, как только банк передаст оплату, — можно закрыть экран и вернуться позже.
        </Hint>
      </>
    );
  } else {
    body = (
      <>
        <Card variant="paper" className={styles.card}>
          <EmptyState
            icon="clock"
            tone="amber"
            title="Ждём подтверждения банка"
            description={`Оплата ${brKop(p.amountKop)} картой · ${WHAT[p.purpose]}. Если страница оплаты закрылась — откройте её снова.`}
            actions={
              p.redirectUrl ? (
                <Button size="sm" icon="card" onClick={() => openExternal(p.redirectUrl!)}>
                  Открыть страницу оплаты
                </Button>
              ) : undefined
            }
          />
        </Card>
        <Hint icon="bell" className={styles.hint}>
          Экран обновляется сам. Когда оплата пройдёт, придёт и уведомление в Telegram.
        </Hint>
      </>
    );
  }

  return (
    <MiniPage title="Оплата" back={back} actions={p?.test ? <Chip tone="amber">тест</Chip> : undefined}>
      <Section title={p ? `${p.method === 'erip' ? 'ЕРИП' : 'Картой онлайн'} · ${brKop(p.amountKop)}` : 'Онлайн-оплата'}>{body}</Section>
    </MiniPage>
  );
}

/** Адрес — из query (?payment=): страница статическая, параметры читаются на клиенте. */
export default function PayReturnPage() {
  return (
    <Suspense fallback={null}>
      <PayReturn />
    </Suspense>
  );
}
