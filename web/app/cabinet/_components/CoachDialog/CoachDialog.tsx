'use client';

import { useEffect, useId, useState } from 'react';
import { Dialog, Field, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { useSaveCoach, type Coach } from '../../coaches.store';

interface CoachDialogProps {
  open: boolean;
  onClose: () => void;
  /** Переименование; без него — новый тренер. */
  coach?: Coach;
  /** Тренер сохранён — например, выбрать его в форме события. */
  onSaved?: (c: Coach) => void;
  /** Организация (Mini App передаёт свою); по умолчанию — выбранная в кабинете. */
  orgId?: string;
}

/** Окно «Новый тренер» / «Тренер»: имя. Открывается из раздела «Тренеры» и из формы события
 *  (пункт «Добавить тренера» в выборе тренера) — не уводит со страницы. */
export function CoachDialog({ open, onClose, coach, onSaved, orgId }: CoachDialogProps) {
  const toast = useToast();
  const uid = useId();
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveCoach(orgId);

  // Каждое открытие — с именем тренера или с чистого листа.
  useEffect(() => {
    if (!open) return;
    setName(coach?.name ?? '');
    setSubmitted(false);
  }, [open, coach]);

  const error = name.trim() ? undefined : 'Введите имя — его увидят игроки';

  const confirm = () => {
    setSubmitted(true);
    if (error) {
      document.getElementById(`${uid}-name`)?.focus();
      return false;
    }
    if (save.isPending) return false;
    save.mutate(
      { id: coach?.id, name: name.trim() },
      {
        onSuccess: saved => {
          toast(coach ? `Тренер «${saved.name}» сохранён` : `Тренер «${saved.name}» добавлен`);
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
      title={coach ? 'Тренер' : 'Новый тренер'}
      description="Игроки увидят тренера в расписании и на странице тренировки."
      confirmLabel={coach ? 'Сохранить' : 'Добавить тренера'}
      onConfirm={confirm}
    >
      <Field id={`${uid}-name`} label="Имя" placeholder="Например, Андрей Ковалёв" value={name} onChange={e => setName(e.target.value)} error={submitted ? error : undefined} maxLength={80} required />
    </Dialog>
  );
}
