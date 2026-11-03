'use client';

import { useEffect, useState } from 'react';
import { Button, Dialog, EmptyState } from '@volley/design-system';
import { apiRaw, errorText } from '../../_lib/api/client';
import { brKop } from '../../_lib/api/format';
import styles from './ReceiptDialog.module.css';

export interface ReceiptPayment {
  id: string;
  /** Кто платил. */
  name: string;
  amountKop: number;
  /** За что: «Основа · 23 окт.». */
  what: string;
}

type Loaded = { url: string; type: string } | { error: string };

/** Окно «Чек об оплате» (GET /payments/:id/receipt): организатор смотрит чек, который прикрепил игрок, и сразу
 *  подтверждает оплату. Фото — в окне, PDF — кнопкой (открывается в браузере). Файл приватный: приходит через API
 *  с входом организатора и живёт как object URL, пока окно открыто. */
export function ReceiptDialog({ payment, onClose, onConfirm }: { payment: ReceiptPayment | null; onClose: () => void; onConfirm?: (p: ReceiptPayment) => void }) {
  const [file, setFile] = useState<Loaded>();

  useEffect(() => {
    if (!payment) return;
    let url: string | null = null;
    let alive = true;
    setFile(undefined);
    apiRaw(`/api/v1/payments/${payment.id}/receipt`)
      .then(async res => {
        const blob = await res.blob();
        url = URL.createObjectURL(blob);
        if (alive) setFile({ url, type: blob.type });
      })
      .catch(e => alive && setFile({ error: errorText(e) }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [payment]);

  const image = file && 'url' in file && file.type.startsWith('image/');
  return (
    <Dialog
      open={!!payment}
      onClose={onClose}
      title="Чек об оплате"
      description={payment ? `${payment.name} · ${brKop(payment.amountKop)} · ${payment.what}` : undefined}
      confirmLabel={onConfirm ? 'Деньги получены' : 'Закрыть'}
      cancelLabel={onConfirm ? 'Закрыть' : undefined}
      onConfirm={() => void (payment && onConfirm?.(payment))}
      size="md"
    >
      <div className={styles.body}>
        {!file ? (
          <p className={styles.note}>Загружаем чек…</p>
        ) : 'error' in file ? (
          <EmptyState size="sm" icon="paperclip" tone="rose" title="Чек не открылся" description={file.error} />
        ) : image ? (
          // eslint-disable-next-line @next/next/no-img-element -- приватный файл: object URL ответа API
          <img src={file.url} alt={`Чек: ${payment?.name ?? ''}`} className={styles.image} />
        ) : (
          <Button variant="ghost" icon="paperclip" fullWidth onClick={() => window.open(file.url, '_blank', 'noopener')}>
            Открыть чек (PDF)
          </Button>
        )}
        <p className={styles.note}>Сверьте сумму и получателя. Подтверждайте, когда деньги пришли на счёт.</p>
      </div>
    </Dialog>
  );
}
