'use client';

import { useState } from 'react';
import { Button, Chip, EmptyState, Field, IconButton, TextArea, Toggle, useConfirm, useToast } from '@volley/design-system';
import { ApiRequestError, errorText, fieldErrors } from '../../../_lib/api/client';
import { fmtDate } from '../../../_lib/api/billing';
import { useConnectMerchant, useDisconnectMerchant, useMerchant, type Merchant } from '../../../_lib/api/online';
import { useCabinetOrgs, useCurrentOrgId } from '../../org.store';
import { SettingsCard, SettingsSubhead } from '../_components/SettingsCard/SettingsCard';
import styles from './Tabs.module.css';

interface MerchantForm {
  shopId: string;
  secretKey: string;
  publicKey: string;
  eripServiceNo: string;
  testMode: boolean;
}

const EMPTY: MerchantForm = { shopId: '', secretKey: '', publicKey: '', eripServiceNo: '', testMode: true };

/** Ошибки формы: 422 по полям ([{ path, message }]) или «ключи не приняты» ({ field }). */
function formErrors(e: unknown): Partial<Record<keyof MerchantForm, string>> {
  const byPath = fieldErrors(e);
  if (Object.keys(byPath).length) return byPath;
  const field = e instanceof ApiRequestError ? (e.details as { field?: unknown } | undefined)?.field : undefined;
  return typeof field === 'string' ? { [field]: e instanceof ApiRequestError ? e.message : '' } : {};
}

/** Онлайн-оплата (GET / PUT / DELETE /orgs/:id/merchant): магазин bePaid группы. Подключает и меняет только владелец;
 *  ключи проверяются у провайдера, секретный ключ хранится зашифрованным и после сохранения не показывается —
 *  при изменении его вводят заново. Адрес уведомлений (notificationUrl) указывают в кабинете bePaid. */
export function OnlineTab() {
  const toast = useToast();
  const confirm = useConfirm();
  const orgId = useCurrentOrgId();
  const isOwner = useCabinetOrgs().current?.role === 'owner';
  const q = useMerchant(orgId);
  const connect = useConnectMerchant(orgId);
  const disconnect = useDisconnectMerchant(orgId);
  const m = q.data;
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<MerchantForm>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof MerchantForm, string>>>({});
  const set = <K extends keyof MerchantForm>(k: K, v: MerchantForm[K]) => {
    setForm(f => ({ ...f, [k]: v }));
    setErrors(e => ({ ...e, [k]: undefined }));
  };

  const startEdit = (cur?: Merchant) => {
    setForm(cur?.connected ? { ...EMPTY, shopId: cur.shopId ?? '', testMode: cur.testMode ?? true } : EMPTY);
    setErrors({});
    setEditing(true);
  };

  const submit = () => {
    const local: typeof errors = {};
    if (!form.shopId.trim()) local.shopId = 'Укажите Shop ID';
    if (form.secretKey.trim().length < 8) local.secretKey = 'Секретный ключ — не короче 8 символов';
    if (Object.keys(local).length) return setErrors(local);
    connect.mutate(
      {
        shopId: form.shopId.trim(),
        secretKey: form.secretKey.trim(),
        publicKey: form.publicKey.trim() || null,
        eripServiceNo: form.eripServiceNo.trim() || null,
        testMode: form.testMode,
      },
      {
        onSuccess: r => {
          setEditing(false);
          setForm(EMPTY);
          toast(`bePaid подключён${r.testMode ? ' · тестовый режим' : ''} — включите карту${r.eripAvailable ? ' и ЕРИП' : ''} в способах оплаты`);
        },
        onError: e => {
          const fe = formErrors(e);
          setErrors(fe);
          if (!Object.keys(fe).length) toast(errorText(e), { tone: 'danger' });
        },
      },
    );
  };

  const off = async () => {
    const ok = await confirm({
      title: 'Отключить bePaid?',
      description: 'Оплата картой и через ЕРИП сразу выключится. Уже проведённые платежи и возвраты по ним сохранятся.',
      confirmLabel: 'Отключить',
      cancelLabel: 'Оставить',
      danger: true,
    });
    if (ok) disconnect.mutate(undefined, { onSuccess: () => toast('bePaid отключён · карта и ЕРИП выключены'), onError: e => toast(errorText(e), { tone: 'danger' }) });
  };

  const copy = (v: string) =>
    navigator.clipboard?.writeText(v).then(
      () => toast('Адрес скопирован'),
      () => toast('Не удалось скопировать — выделите адрес вручную', { tone: 'danger' }),
    );

  if (!m)
    return (
      <SettingsCard title="Онлайн-оплата">
        {q.error ? <EmptyState size="sm" icon="close" tone="rose" title="Не удалось загрузить настройки bePaid" description={errorText(q.error)} /> : null}
      </SettingsCard>
    );

  return (
    <div className={styles.stack}>
      <SettingsCard
        title="bePaid"
        sub="Игроки платят картой или через ЕРИП, деньги приходят на счёт группы в bePaid, оплата сама попадает в кассу."
        aside={
          <Chip size="sm" tone={m.connected ? (m.testMode ? 'amber' : 'grass') : 'neutral'}>
            {m.connected ? (m.testMode ? 'тестовый режим' : 'подключён') : 'не подключён'}
          </Chip>
        }
      >
        {m.connected && !editing ? (
          <dl className={styles.dl}>
            <dt>Shop ID</dt>
            <dd className={styles.mono}>{m.shopId}</dd>
            <dt>Секретный ключ</dt>
            <dd>сохранён, не показывается</dd>
            <dt>ЕРИП</dt>
            <dd>{m.eripAvailable ? 'номер услуги указан' : 'не настроен — только карты'}</dd>
            <dt>Подпись уведомлений</dt>
            <dd>{m.signatureCheck ? 'проверяется публичным ключом' : 'без проверки подписи'}</dd>
            {m.connectedAt ? (
              <>
                <dt>Подключён</dt>
                <dd>{fmtDate(m.connectedAt)}</dd>
              </>
            ) : null}
          </dl>
        ) : null}

        {!isOwner && !m.connected ? (
          <p className={styles.note}>
            <span>Подключить bePaid может только владелец группы.</span>
          </p>
        ) : null}

        {isOwner && editing ? (
          <div className={styles.formGrid}>
            <Field label="Shop ID" value={form.shopId} onChange={e => set('shopId', e.target.value)} error={errors.shopId} autoComplete="off" maxLength={40} />
            <Field
              label="Секретный ключ"
              type="password"
              value={form.secretKey}
              onChange={e => set('secretKey', e.target.value)}
              error={errors.secretKey}
              autoComplete="new-password"
              placeholder={m.connected ? 'введите заново' : undefined}
              maxLength={200}
            />
            <Field
              label="Номер услуги ЕРИП"
              value={form.eripServiceNo}
              onChange={e => set('eripServiceNo', e.target.value)}
              error={errors.eripServiceNo}
              placeholder="необязательно — без него только карты"
              maxLength={20}
            />
            <div />
            <TextArea
              className={styles.full}
              label="Публичный ключ для подписи"
              rows={3}
              value={form.publicKey}
              onChange={e => set('publicKey', e.target.value)}
              error={errors.publicKey}
              placeholder="необязательно — из кабинета bePaid; уведомления будут проверяться по подписи"
              maxLength={2000}
            />
            <Toggle
              className={styles.full}
              label="Тестовый режим"
              description="Платежи тестовыми картами bePaid, деньги не списываются. Выключите, когда магазин готов принимать оплату."
              checked={form.testMode}
              onChange={v => set('testMode', v)}
            />
          </div>
        ) : null}

        {isOwner ? (
          <div className={styles.actions}>
            {editing ? (
              <>
                <Button size="sm" onClick={submit} disabled={connect.isPending}>
                  {m.connected ? 'Сохранить ключи' : 'Подключить'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  Отмена
                </Button>
              </>
            ) : m.connected ? (
              <>
                <Button variant="ghost" size="sm" icon="edit" onClick={() => startEdit(m)}>
                  Изменить ключи
                </Button>
                <Button variant="danger-ghost" size="sm" onClick={() => void off()} disabled={disconnect.isPending}>
                  Отключить
                </Button>
              </>
            ) : (
              <Button size="sm" icon="card" onClick={() => startEdit()}>
                Подключить bePaid
              </Button>
            )}
          </div>
        ) : null}
      </SettingsCard>

      <SettingsCard title="Адрес для уведомлений" sub="Укажите его в кабинете bePaid (Notification URL) — по нему приходят результаты оплат.">
        <div className={styles.invite}>
          <Field className={styles.inviteField} aria-label="Адрес для уведомлений" readOnly value={m.notificationUrl} />
          <IconButton icon="copy" label="Скопировать адрес" onClick={() => copy(m.notificationUrl)} />
        </div>
        <div className={styles.block}>
          <SettingsSubhead
            size="base"
            title="Как проходит оплата"
            sub="Игрок выбирает «Картой онлайн» или «ЕРИП» в Mini App → страница bePaid → банк подтверждает → запись или абонемент оплачены, движение — в кассе."
          />
        </div>
      </SettingsCard>
    </div>
  );
}
