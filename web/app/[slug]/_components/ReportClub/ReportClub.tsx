'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, Dialog, RadioCard, TextArea, useConfirm, useToast } from '@volley/design-system';
import type { Schemas } from '@volley/api-client';
import { api, errorText, isApiError, unwrap } from '../../../_lib/api/client';
import { useMe } from '../../../_lib/api/me';
import styles from './ReportClub.module.css';

type Reason = Schemas['ClubReportDto']['reason'];

const REASONS: { value: Reason; label: string; description: string }[] = [
  { value: 'fake', label: 'Группы нет или это фейк', description: 'Игр по расписанию не бывает, данные выдуманы' },
  { value: 'scam', label: 'Мошенничество', description: 'Просят деньги вперёд и пропадают' },
  { value: 'offensive', label: 'Оскорбительное содержание', description: 'Название, описание или логотип' },
  { value: 'other', label: 'Другое', description: 'Опишите в комментарии' },
];

/** «Пожаловаться» на странице группы (постмодерация каталога): причина и комментарий →
 *  POST /clubs/:slug/reports. Жалобу видит админ платформы (раздел «Жалобы»). Без входа — сначала вход. */
export function ReportClub({ slug, name, className }: { slug: string; name: string; className?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string>();
  const send = useMutation({
    mutationFn: (body: { reason: Reason; comment: string }) => unwrap(api.POST('/api/v1/clubs/{slug}/reports', { params: { path: { slug } }, body })),
  });

  const signIn = async () => {
    const ok = await confirm({
      title: 'Войдите через Telegram',
      description: 'Жалобу отправим от вашего Telegram-аккаунта — так мы отсеиваем ложные жалобы. Организатор её не увидит.',
      confirmLabel: 'Войти через Telegram',
    });
    if (ok) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  };

  // Сессия неизвестна (нет входа или /me ещё не ответил) — сначала вход; 401 при отправке — тоже
  const start = () => (me.data ? setOpen(true) : void signIn());

  const submit = () => {
    if (!reason) {
      setError('Выберите причину');
      return false;
    }
    if (reason === 'other' && !comment.trim()) {
      setError('Опишите, что не так');
      return false;
    }
    send.mutate(
      { reason, comment: comment.trim() },
      {
        onSuccess: () => toast('Жалоба отправлена · спасибо, проверим'),
        onError: e =>
          isApiError(e, 401)
            ? void signIn()
            : toast(isApiError(e, 409) ? 'Вы уже пожаловались — жалоба на рассмотрении' : errorText(e), { tone: isApiError(e, 409) ? undefined : 'danger' }),
      },
    );
    setReason(null);
    setComment('');
    setError(undefined);
    return true;
  };

  return (
    <>
      <Button variant="ghost" size="sm" icon="flag" onClick={start} className={className}>
        Пожаловаться
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title={`Жалоба на «${name}»`}
        description="Проверим группу и, если правила нарушены, скроем её из каталога. Организатор не узнает, кто пожаловался."
        confirmLabel="Отправить"
        onConfirm={submit}
      >
        <div role="radiogroup" aria-label="Причина" className={styles.reasons}>
          {REASONS.map(r => (
            <RadioCard
              key={r.value}
              value={r.value}
              checked={reason === r.value}
              onChange={() => {
                setReason(r.value);
                setError(undefined);
              }}
              label={r.label}
              description={r.description}
            />
          ))}
        </div>
        <TextArea
          label="Комментарий"
          rows={3}
          maxLength={1000}
          placeholder="Что случилось — коротко"
          value={comment}
          onChange={e => setComment(e.target.value)}
          error={error}
          className={styles.comment}
        />
      </Dialog>
    </>
  );
}
