'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Caption, Card, EmptyState, FileButton, Icon, Numeral, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { RECEIPT_ACCEPT, RECEIPT_MAX_BYTES, receiptType, useBotReceipt, useMarkPaid, usePurchasePlan, useUploadReceipt } from '../../../_lib/api/player';
import { BOT_USERNAME } from '../../../_lib/site';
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

  /** Отправить чек организатору: запись — «оплатил ЕРИП», абонемент — заявка на покупку. */
  const submit = (key: string, fromBot = false) => {
    const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });
    const sent = fromBot ? 'Чек из бота принят' : 'Чек отправлен';
    if (booking)
      mark.mutate(
        { bookingId: booking, method: 'erip', eventId: event ?? undefined, receiptKey: key },
        {
          onSuccess: () => {
            toast(`${sent} · ${brKop(amountKop)} · организатор подтвердит`);
            router.push(back);
          },
          onError: fail,
        },
      );
    else if (plan && org)
      purchase.mutate(
        { orgId: org, planId: plan, method: 'erip', receiptKey: key },
        {
          onSuccess: () => {
            toast(`${sent} · «${title}» · ${brKop(amountKop)} · ждёт подтверждения оплаты`);
            router.push(MINI_ROUTES.subs);
          },
          onError: fail,
        },
      );
  };
  const paid = () => {
    if (busy) return;
    if (!receipt) return toast('Прикрепите чек об оплате', { tone: 'danger' });
    submit(receipt.key);
  };

  // Чек из бота засчитывается без «Отправить чек» (решение 26.11.2026): игрок в приложении банка жмёт «Поделиться» →
  // Telegram → бот. Одна запись с долгом — бот отправил чек сам: экран этой записи только сообщает об этом и уходит
  // назад. Иначе экран, пока открыт, отправляет свежий чек из бота за свою запись или абонемент.
  const fromBot = useBotReceipt(!!details && !!(booking || plan)).data;
  const adopted = useRef<string>(undefined);
  useEffect(() => {
    if (!fromBot || fromBot.receiptKey === adopted.current || busy) return;
    if (fromBot.usedAt) {
      if (!booking || fromBot.bookingId !== booking) return;
      adopted.current = fromBot.receiptKey;
      toast(`Чек из бота принят · ${brKop(amountKop)} · организатор подтвердит`);
      router.push(back);
      return;
    }
    adopted.current = fromBot.receiptKey;
    setReceipt({ key: fromBot.receiptKey, name: fromBot.type === 'application/pdf' ? 'Чек из Telegram (PDF)' : 'Чек из Telegram', preview: null });
    submit(fromBot.receiptKey, true);
    // submit — новый на каждом рендере; эффект срабатывает на новый чек из бота
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromBot, busy]);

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
        {/* Сумма и лицевой счёт — две плитки в ряд (26.11.2026): сумма слева, счёт-кнопка «Копировать» справа */}
        <div className={styles.pair}>
          <Card variant="paper" radius="tile" className={styles.tile}>
            <span className={styles.tileLabel}>К оплате</span>
            <Numeral as="span" size="lg">
              {brKop(amountKop)}
            </Numeral>
            {info?.recipient ? <span className={styles.tileSub}>{info.recipient}</span> : null}
          </Card>
          {account ? (
            <Card as="button" type="button" variant="paper" radius="tile" className={styles.tile} onClick={() => copy(account)} aria-label={`Скопировать лицевой счёт ${account}`}>
              <span className={styles.tileLabel}>Лицевой счёт</span>
              <Numeral as="span" size="lg">
                {account}
              </Numeral>
              <span className={styles.copy}>
                <Icon name="copy" size={14} />
                Копировать
              </span>
            </Card>
          ) : null}
        </div>
        {details.link ? (
          <Button fullWidth variant="ghost" icon="link" onClick={() => openExternal(details.link!)} className={styles.open}>
            Оплатить в приложении банка
          </Button>
        ) : null}
        {info?.amountKop && info.amountKop !== amountKop ? (
          <Hint icon="wallet" tone="warm" className={styles.hint}>
            Банк может предложить {brKop(info.amountKop)} — проверьте и укажите {brKop(amountKop)}.
          </Hint>
        ) : null}

        {steps.length || account ? (
          <Section title={details.link ? 'Если ссылка не открылась' : 'Как оплатить в ЕРИП'}>
            <Card variant="paper" className={styles.card}>
              <ol className={styles.steps}>
                {[
                  ...steps,
                  ...(account
                    ? [
                        <>
                          Введите лицевой счёт <b>{account}</b>
                        </>,
                      ]
                    : []),
                  <>
                    Укажите сумму <b>{brKop(amountKop)}</b> и оплатите
                  </>,
                ].map((s, i) => (
                  <li key={i} className={styles.step}>
                    <span className={styles.num} aria-hidden>
                      {i + 1}
                    </span>
                    <span className={styles.stepText}>{s}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </Section>
        ) : null}

        <Section title="Чек об оплате">
          {receipt ? (
            <Card variant="paper" className={styles.receipt}>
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
                <span className={styles.receiptSub}>
                  <Icon name="check" size={14} />
                  Чек прикреплён
                </span>
              </div>
              <FileButton size="sm" variant="ghost" accept={RECEIPT_ACCEPT} onFile={attach} disabled={busy}>
                Заменить
              </FileButton>
            </Card>
          ) : (
            <Card variant="paper" className={styles.tips}>
              <p className={styles.tipsLead}>Без чека организатор не подтвердит оплату. Проще всего — так:</p>
              <span className={styles.tip}>
                <Icon name="tg" size={16} className={styles.tipIcon} />
                <span>
                  <b>Перешлите чек боту.</b> В приложении банка у чека нажмите «Поделиться» → Telegram → @{BOT_USERNAME}. Чек сразу уйдёт организатору
                </span>
              </span>
              <span className={styles.tip}>
                <Icon name="image" size={16} className={styles.tipIcon} />
                <span>
                  <b>Или скриншот</b> чека — нажмите «Прикрепить чек», он будет первым в галерее
                </span>
              </span>
            </Card>
          )}
        </Section>
      </>
    );
  }

  return (
    <MiniPage
      title="Оплата через ЕРИП"
      sub={title || undefined}
      back={back}
      floatingFooter={
        details && (booking || plan) ? (
          receipt ? (
            <Button size="lg" fullWidth onClick={paid} disabled={busy}>
              {mark.isPending || purchase.isPending ? 'Отправляем чек…' : `Отправить чек · ${brKop(amountKop)}`}
            </Button>
          ) : (
            <FileButton size="lg" fullWidth icon="paperclip" accept={RECEIPT_ACCEPT} onFile={attach} disabled={busy}>
              {upload.isPending ? 'Загружаем чек…' : 'Прикрепить чек'}
            </FileButton>
          )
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
