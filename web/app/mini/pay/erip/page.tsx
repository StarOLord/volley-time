'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Caption, Card, EmptyState, FileButton, Icon, IconButton, Numeral, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { RECEIPT_ACCEPT, RECEIPT_MAX_BYTES, receiptType, useMarkPaid, usePurchasePlan, useUploadReceipt } from '../../../_lib/api/player';
import { eripSteps, readEripLink } from '../../../_lib/erip';
import { Hint } from '../../_components/Hint/Hint';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { useOrgPayMethods } from '../../_lib/pay';
import { openExternal } from '../../_lib/telegram';
import { MINI_ROUTES, eventRoute } from '../../routes';
import styles from './EripPay.module.css';

/** Оплата через свой ЕРИП организации (/mini/pay/erip?org=&amountKop=&title=&booking=&event= | &plan=).
 *  Реквизиты — rules.erip страницы группы: «Оплатить в приложении банка» открывает платёжную ссылку организации
 *  (pay.raschet.by → приложение банка с заполненными реквизитами), запасной путь — лицевой счёт с копированием и шаги
 *  в дереве ЕРИП. Чек об оплате обязателен (решение продукта 22.10.2026): «Прикрепить чек» (фото или PDF → POST
 *  /me/receipts), затем «Отправить чек» — запись → POST /bookings/:id/payments {method: erip, receiptKey}, абонемент →
 *  POST /orgs/:id/plans/:planId/purchase {method: erip, receiptKey}; организатор смотрит чек и подтверждает. */
function EripPay() {
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const org = params.get('org') ?? undefined;
  const amountKop = Number(params.get('amountKop')) || 0;
  const title = params.get('title') ?? '';
  const booking = params.get('booking');
  const event = params.get('event');
  const plan = params.get('plan');
  const pm = useOrgPayMethods(org);
  const details = pm.eripDetails;
  const mark = useMarkPaid();
  const purchase = usePurchasePlan();
  const upload = useUploadReceipt();
  const [receipt, setReceipt] = useState<{ key: string; name: string; preview: string | null }>();
  const busy = mark.isPending || purchase.isPending || upload.isPending;
  // Превью фото — object URL, освобождается при замене чека и уходе с экрана
  useEffect(() => () => void (receipt?.preview && URL.revokeObjectURL(receipt.preview)), [receipt]);

  const attach = (file: File) => {
    const type = receiptType(file);
    if (!type) return toast('Нужно фото чека или PDF', { tone: 'danger' });
    if (file.size > RECEIPT_MAX_BYTES) return toast('Файл больше 10 МБ — сделайте скриншот чека', { tone: 'danger' });
    upload.mutate(
      { file, type },
      {
        onSuccess: r => setReceipt({ key: r.receiptKey, name: file.name || 'чек', preview: type.startsWith('image/') && type !== 'image/heic' && type !== 'image/heif' ? URL.createObjectURL(file) : null }),
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
  };
  const back = event ? eventRoute(event) : plan ? MINI_ROUTES.subsBuy : MINI_ROUTES.bookings;

  const info = details?.link ? readEripLink(details.link) : null;
  const account = details?.account || info?.account || null;
  const steps = details ? eripSteps(details.path) : [];
  // Первый шаг — сам ЕРИП, если организатор его не написал
  if (steps.length && !/расч[её]т|ерип/i.test(steps[0])) steps.unshift('Система «Расчёт» (ЕРИП)');

  const copy = (v: string) => {
    navigator.clipboard?.writeText(v).then(
      () => toast('Лицевой счёт скопирован'),
      () => toast('Не удалось скопировать — выделите номер вручную', { tone: 'danger' }),
    );
  };

  const paid = () => {
    if (busy) return;
    if (!receipt) return toast('Прикрепите чек об оплате', { tone: 'danger' });
    const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });
    if (booking)
      mark.mutate(
        { bookingId: booking, method: 'erip', eventId: event ?? undefined, receiptKey: receipt.key },
        {
          onSuccess: () => {
            toast(`Чек отправлен · ${brKop(amountKop)} · организатор подтвердит`);
            router.push(back);
          },
          onError: fail,
        },
      );
    else if (plan && org)
      purchase.mutate(
        { orgId: org, planId: plan, method: 'erip', receiptKey: receipt.key },
        {
          onSuccess: () => {
            toast(`Заявка на «${title}» · ${brKop(amountKop)} · ждёт подтверждения оплаты`);
            router.push(MINI_ROUTES.subs);
          },
          onError: fail,
        },
      );
  };

  let body;
  if ((!booking && !plan) || !org) {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState icon="wallet" tone="rose" title="Нечего оплачивать" description="Ссылка устарела — откройте запись или абонемент заново." />
      </Card>
    );
  } else if (!pm.known) {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState icon="clock" title="Загружаем реквизиты…" />
      </Card>
    );
  } else if (!details) {
    body = (
      <Card variant="paper" className={styles.card}>
        <EmptyState icon="close" tone="rose" title="Организатор не принимает ЕРИП" description="Выберите другой способ оплаты." />
      </Card>
    );
  } else {
    body = (
      <>
        <Card variant="paper" className={styles.card}>
          <Caption tone="mute">К оплате</Caption>
          <Numeral as="div" size="xl">
            {brKop(amountKop)}
          </Numeral>
          {info?.recipient ? (
            <div className={styles.gap}>
              <Caption tone="mute">Получатель</Caption>
              <div className={styles.recipient}>{info.recipient}</div>
            </div>
          ) : null}
          {account ? (
            <div className={styles.gap}>
              <Caption tone="mute">Лицевой счёт</Caption>
              <div className={styles.row}>
                <Numeral as="div" size="lg">
                  {account}
                </Numeral>
                <IconButton icon="copy" label="Скопировать лицевой счёт" onClick={() => copy(account)} />
              </div>
            </div>
          ) : null}
          {details.link ? (
            <Button fullWidth icon="link" onClick={() => openExternal(details.link!)} className={styles.open}>
              Оплатить в приложении банка
            </Button>
          ) : null}
        </Card>
        {info?.amountKop && info.amountKop !== amountKop ? (
          <Hint icon="wallet" className={styles.hint}>
            Банк может предложить {brKop(info.amountKop)} — проверьте и укажите {brKop(amountKop)}.
          </Hint>
        ) : null}

        {steps.length || account ? (
          <Section title={details.link ? 'Если ссылка не открылась' : 'Как оплатить в ЕРИП'}>
            <Card variant="paper" className={styles.card}>
              <ol className={styles.steps}>
                {steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
                {account ? (
                  <li>
                    Введите лицевой счёт <b>{account}</b>
                  </li>
                ) : null}
                <li>
                  Укажите сумму <b>{brKop(amountKop)}</b> и оплатите
                </li>
              </ol>
            </Card>
          </Section>
        ) : null}
        <Section title="Чек об оплате">
          <Card variant="paper" className={styles.card}>
            {receipt ? (
              <div className={styles.receipt}>
                {receipt.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- локальный object URL выбранного файла
                  <img src={receipt.preview} alt="Чек" className={styles.preview} />
                ) : (
                  <span className={styles.fileIcon} aria-hidden>
                    <Icon name="paperclip" size={18} />
                  </span>
                )}
                <div className={styles.receiptText}>
                  <span className={styles.receiptName}>{receipt.name}</span>
                  <span className={styles.receiptSub}>Чек прикреплён</span>
                </div>
                <FileButton size="sm" variant="ghost" accept={RECEIPT_ACCEPT} onFile={attach} disabled={busy}>
                  Заменить
                </FileButton>
              </div>
            ) : (
              <>
                <p className={styles.receiptLead}>
                  Оплатили — сохраните чек в приложении банка (скриншот или PDF) и прикрепите его. Без чека организатор не подтвердит оплату.
                </p>
                <FileButton fullWidth icon="paperclip" accept={RECEIPT_ACCEPT} onFile={attach} disabled={busy} className={styles.open}>
                  {upload.isPending ? 'Загружаем чек…' : 'Прикрепить чек'}
                </FileButton>
              </>
            )}
          </Card>
        </Section>
      </>
    );
  }

  return (
    <MiniPage
      title="Оплата через ЕРИП"
      sub={title || undefined}
      back={back}
      footer={
        details && (booking || plan) ? (
          <Button size="lg" fullWidth onClick={paid} disabled={busy || !receipt}>
            {receipt ? `Отправить чек · ${brKop(amountKop)}` : 'Сначала прикрепите чек'}
          </Button>
        ) : undefined
      }
    >
      {body}
    </MiniPage>
  );
}

/** Параметры — из query: страница статическая, читаются на клиенте. */
export default function EripPayPage() {
  return (
    <Suspense fallback={null}>
      <EripPay />
    </Suspense>
  );
}
