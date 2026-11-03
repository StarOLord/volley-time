'use client';

import { useEffect, useId, useState } from 'react';
import { Dialog, Field, useToast } from '@volley/design-system';
import { parseMoney } from '../../events/new/eventCreate.data';
import { errorText } from '../../../_lib/api/client';
import { useSaveVenue, type Venue } from '../../venues.store';
import styles from './VenueDialog.module.css';

interface VenueDialogProps {
  open: boolean;
  onClose: () => void;
  /** Редактирование; без него — новый зал. */
  venue?: Venue;
  /** Зал сохранён — например, выбрать его в форме события. */
  onSaved?: (v: Venue) => void;
}

type Errors = Partial<Record<'name' | 'address' | 'rate', string>>;

/** Окно «Новый зал» / «Зал»: название, адрес, аренда в час. Открывается из настроек и из формы
 *  события (пункт «Добавить зал» в выборе зала) — не уводит со страницы. */
export function VenueDialog({ open, onClose, venue, onSaved }: VenueDialogProps) {
  const toast = useToast();
  const uid = useId();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [rate, setRate] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveVenue();

  // Каждое открытие — с данными зала или с чистого листа.
  useEffect(() => {
    if (!open) return;
    setName(venue?.name ?? '');
    setAddress(venue?.address ?? '');
    setRate(venue?.rate ? String(venue.rate) : '');
    setSubmitted(false);
  }, [open, venue]);

  const rateNum = rate.trim() ? parseMoney(rate) : null;
  const errors: Errors = {};
  if (!name.trim()) errors.name = 'Введите название — его увидят игроки';
  if (!address.trim()) errors.address = 'Укажите адрес — по нему зал откроется на карте';
  if (rateNum !== null && !(rateNum >= 0)) errors.rate = 'Число, например 15';
  const shown = submitted ? errors : {};

  const confirm = () => {
    setSubmitted(true);
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
      return false;
    }
    if (save.isPending) return false;
    // Окно закрывается после ответа API: ошибка — тост, данные в полях остаются
    save.mutate(
      { id: venue?.id, name: name.trim(), address: address.trim(), rate: rateNum },
      {
        onSuccess: saved => {
          toast(venue ? `Зал «${saved.name}» сохранён` : `Зал «${saved.name}» добавлен`);
          onSaved?.(saved);
          onClose();
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={venue ? 'Зал' : 'Новый зал'}
      description="Зал появится в выборе при создании событий."
      confirmLabel={venue ? 'Сохранить' : 'Добавить зал'}
      onConfirm={confirm}
    >
      <div className={styles.fields}>
        <Field id={`${uid}-name`} label="Название" placeholder="Например, школа или спорткомплекс" value={name} onChange={e => setName(e.target.value)} error={shown.name} required />
        <Field id={`${uid}-address`} label="Адрес" placeholder="Улица и дом" value={address} onChange={e => setAddress(e.target.value)} error={shown.address} required />
        <Field
          id={`${uid}-rate`}
          label="Аренда за час — необязательно"
          inputMode="decimal"
          suffix="BYN"
          value={rate}
          onChange={e => setRate(e.target.value)}
          error={shown.rate}
        />
      </div>
    </Dialog>
  );
}
