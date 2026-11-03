'use client';

import { useEffect, useState } from 'react';
import type { Schemas } from '@volley/api-client';
import { Button, Dialog, EmptyState, Field, FileButton, Notice, TextArea, Toggle, useToast } from '@volley/design-system';
import { errorText, fieldErrors } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { useMerchant } from '../../../_lib/api/online';
import { readEripLink, readQrImage } from '../../../_lib/erip';
import { useOrgSettings, useSaveOrgSettings } from '../../cabinet.settings';
import { useCurrentOrgId } from '../../org.store';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { ONLINE_PAYMENTS_ENABLED, PAY_METHODS, type PayMethodKey } from '../settings.data';
import styles from './Tabs.module.css';

const ERIP_PATH_PLACEHOLDER = 'Система «Расчёт» (ЕРИП)\nСервис E-POS\nE-POS оплата товаров и услуг';

/** Способы оплаты (PATCH /orgs/:id/settings → paymentMethods): наличные, перевод и ЕРИП — организатор подтверждает
 *  оплату сам; карта — после подключения bePaid; пока онлайн-оплата отложена (`ONLINE_PAYMENTS_ENABLED`) — недоступна
 *  с подписью «в следующих обновлениях» (включённую ранее можно только выключить). Ошибка — откат тумблера и тост.
 *  Реквизиты — в окне по кнопке «Настроить» в строке способа: перевод — `transferDetails` (игрокам при оплате
 *  переводом); ЕРИП — свой у организации (`erip`: ссылка pay.raschet.by или QR-код, лицевой счёт, путь в дереве ЕРИП),
 *  без ссылки и счёта не включается (409 erip_required); карта — ссылка на вкладку «Онлайн-оплата». */
export function PaymentsTab() {
  const toast = useToast();
  const orgId = useCurrentOrgId();
  const q = useOrgSettings(orgId);
  const merchant = useMerchant(ONLINE_PAYMENTS_ENABLED ? orgId : undefined).data;
  const save = useSaveOrgSettings(orgId);
  const methods = q.data?.paymentMethods;
  const [editing, setEditing] = useState<'transfer' | 'erip' | null>(null);

  if (!q.data)
    return (
      <SettingsCard title="Способы оплаты">
        {q.error ? <EmptyState size="sm" icon="close" tone="rose" title="Не удалось загрузить настройки" description={errorText(q.error)} /> : null}
      </SettingsCard>
    );

  const eripSaved = !!(q.data.erip?.link || q.data.erip?.account);
  const unavailable = (key: PayMethodKey): string | null => {
    if (key === 'erip') return eripSaved ? null : 'Сначала настройте реквизиты ЕРИП';
    if (key !== 'card') return null;
    if (!ONLINE_PAYMENTS_ENABLED) return 'Через bePaid — появится в следующих обновлениях';
    if (!merchant?.connected) return 'Сначала подключите bePaid';
    return null;
  };

  const setup = (key: PayMethodKey) => {
    const btn = (props: { href?: string; onClick?: () => void }) => (
      <Button size="sm" variant="ghost" {...props}>
        Настроить
      </Button>
    );
    if (key === 'transfer' || key === 'erip') return btn({ onClick: () => setEditing(key) });
    if (key === 'card' && ONLINE_PAYMENTS_ENABLED) return btn({ href: '?tab=online' });
    return undefined;
  };

  const toggle = (key: PayMethodKey, label: string, next: boolean) => {
    if (!methods) return;
    if (!next && Object.entries(methods).every(([k, on]) => k === key || !on)) {
      toast('Оставьте хотя бы один способ оплаты', { tone: 'danger' });
      return;
    }
    save.mutate({ paymentMethods: { ...methods, [key]: next } }, { onSuccess: () => toast(next ? `${label} · включено` : `${label} · выключено`) });
  };

  return (
    <>
      <SettingsCard title="Способы оплаты" sub="Что игрок увидит при записи и покупке абонемента.">
        <ul className={`${styles.radios} ${styles.plainList}`}>
          {PAY_METHODS.map(p => {
            const why = unavailable(p.key);
            return (
              <li key={p.key}>
                <Toggle
                  label={p.label}
                  description={why ?? p.sub}
                  checked={!!methods?.[p.key]}
                  disabled={!!why && !methods?.[p.key]}
                  action={setup(p.key)}
                  onChange={next => toggle(p.key, p.label, next)}
                />
              </li>
            );
          })}
        </ul>
      </SettingsCard>
      <TransferDialog open={editing === 'transfer'} onClose={() => setEditing(null)} settings={q.data} orgId={orgId} />
      <EripDialog open={editing === 'erip'} onClose={() => setEditing(null)} settings={q.data} orgId={orgId} />
    </>
  );
}

interface SetupDialogProps {
  open: boolean;
  onClose: () => void;
  settings: Schemas['OrgSettingsDto'];
  orgId: string | undefined;
}

/** Окно «Реквизиты для перевода»: текст, который игрок видит при оплате переводом. */
function TransferDialog({ open, onClose, settings, orgId }: SetupDialogProps) {
  const toast = useToast();
  const save = useSaveOrgSettings(orgId);
  const [details, setDetails] = useState('');
  // Поля заполняются при открытии; оптимистичное сохранение и откат их не трогают.
  useEffect(() => {
    if (open) setDetails(settings.transferDetails ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const confirm = () => {
    if (details.trim() === (settings.transferDetails ?? '').trim()) return true;
    if (save.isPending) return false;
    save.mutate(
      { transferDetails: details.trim() },
      {
        onSuccess: () => {
          toast('Реквизиты сохранены');
          onClose();
        },
      },
    );
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title="Реквизиты для перевода"
      description="Игрок видит их, когда выбирает оплату переводом."
      confirmLabel="Сохранить"
      onConfirm={confirm}
    >
      <TextArea
        label="Реквизиты"
        rows={3}
        maxLength={500}
        value={details}
        placeholder="Банк, номер карты или счёта, получатель"
        onChange={e => setDetails(e.target.value)}
      />
    </Dialog>
  );
}

/** Окно «ЕРИП»: платёжная ссылка (или QR-код с ней), лицевой счёт, путь в дереве ЕРИП. */
function EripDialog({ open, onClose, settings, orgId }: SetupDialogProps) {
  const toast = useToast();
  const save = useSaveOrgSettings(orgId);
  const saved = settings.erip;
  const [erip, setErip] = useState({ link: '', account: '', path: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reading, setReading] = useState(false);
  // Поля заполняются при открытии; оптимистичное сохранение и откат их не трогают.
  useEffect(() => {
    if (!open) return;
    setErip({ link: saved?.link ?? '', account: saved?.account ?? '', path: saved?.path ?? '' });
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setField = (key: keyof typeof erip, value: string) => {
    setErip(e => ({ ...e, [key]: value }));
    setErrors(({ [`erip.${key}`]: _, ...rest }) => rest);
  };
  const linkInfo = erip.link.trim() ? readEripLink(erip.link) : null;
  const changed =
    erip.link.trim() !== (saved?.link ?? '') || erip.account.trim() !== (saved?.account ?? '') || erip.path.trim() !== (saved?.path ?? '');

  const pickQr = async (file: File) => {
    setReading(true);
    try {
      const text = await readQrImage(file);
      if (!text) toast('На картинке не нашли QR-код — попробуйте снимок крупнее', { tone: 'danger' });
      else if (!readEripLink(text)) toast('Это QR-код, но не платёжная ссылка ЕРИП', { tone: 'danger' });
      else {
        setField('link', text);
        toast('Ссылка из QR-кода добавлена — проверьте и сохраните');
      }
    } catch {
      toast('Не удалось прочитать картинку', { tone: 'danger' });
    } finally {
      setReading(false);
    }
  };

  const confirm = () => {
    if (!changed) return true;
    if (save.isPending) return false;
    save.mutate(
      { erip: { link: erip.link.trim() || null, account: erip.account.trim(), path: erip.path.trim() } },
      {
        onSuccess: () => {
          toast('Реквизиты ЕРИП сохранены');
          onClose();
        },
        onError: e => setErrors(fieldErrors(e)),
      },
    );
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title="ЕРИП"
      description="Ваш приём оплаты через ЕРИП. Игрок откроет ссылку в приложении банка или пройдёт путь в ЕРИП, потом отметит «Я оплатил» — вы подтвердите в кассе."
      confirmLabel="Сохранить"
      onConfirm={confirm}
    >
      <Field
        label="Платёжная ссылка"
        value={erip.link}
        placeholder="https://pay.raschet.by/?param=…"
        error={errors['erip.link']}
        onChange={e => setField('link', e.target.value)}
      />
      <div className={styles.hint}>
        {linkInfo
          ? [linkInfo.recipient && `Получатель: ${linkInfo.recipient}`, linkInfo.account && `лицевой счёт ${linkInfo.account}`].filter(Boolean).join(' · ') ||
            'Ссылка ЕРИП'
          : erip.link.trim()
            ? 'Не похоже на платёжную ссылку ЕРИП'
            : 'Ссылка из личного кабинета E-POS, EasyPay или банка.'}
      </div>
      <div className={styles.actions}>
        <FileButton variant="ghost" size="sm" icon="qr" accept="image/png,image/jpeg,image/webp" onFile={pickQr} disabled={reading}>
          {reading ? 'Читаем QR-код…' : 'Загрузить QR-код'}
        </FileButton>
      </div>
      {linkInfo?.amountKop ? (
        <Notice tone="amber" icon="wallet" title={`В ссылке указана сумма ${brKop(linkInfo.amountKop)}`} className={styles.block}>
          Банк предложит игроку именно её. Если цена тренировок разная, возьмите в E-POS или банке ссылку без суммы — игрок введёт
          сумму сам, мы её подскажем.
        </Notice>
      ) : null}
      <div className={styles.formGrid}>
        <Field
          label="Лицевой счёт"
          value={erip.account}
          placeholder={linkInfo?.account ?? '34462-1-3'}
          maxLength={40}
          error={errors['erip.account']}
          onChange={e => setField('account', e.target.value)}
        />
        <TextArea
          className={styles.full}
          label="Путь в ЕРИП"
          rows={4}
          maxLength={500}
          value={erip.path}
          placeholder={ERIP_PATH_PLACEHOLDER}
          error={errors['erip.path']}
          onChange={e => setField('path', e.target.value)}
        />
      </div>
      <div className={styles.hint}>По шагу на строку — игрок увидит их, если ссылка не откроется.</div>
    </Dialog>
  );
}
