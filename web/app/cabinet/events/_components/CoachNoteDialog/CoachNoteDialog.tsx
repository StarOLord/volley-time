'use client';

import { useEffect, useState } from 'react';
import { Dialog, Select, TextArea, useToast } from '@volley/design-system';
import { errorText } from '../../../../_lib/api/client';
import { useUpdateCoachNote } from '../../../../_lib/api/events';
import { CoachDialog } from '../../../_components/CoachDialog/CoachDialog';
import { useCoaches } from '../../../coaches.store';
import styles from './CoachNoteDialog.module.css';

interface CoachNoteDialogProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
  coachId: string | null;
  note: string | null;
  /** Организация события (Mini App); по умолчанию — выбранная в кабинете. */
  orgId?: string;
}

/** Окно «Тренер и заметка» события (решение 25.11.2026): выбор тренера из справочника (+ «Добавить тренера»)
 *  и заметка для игроков до 300 символов. PATCH /events/:id; игрокам ничего не отправляется. */
export function CoachNoteDialog({ open, onClose, eventId, coachId, note, orgId }: CoachNoteDialogProps) {
  const toast = useToast();
  const coaches = useCoaches(orgId);
  const save = useUpdateCoachNote();
  const [coach, setCoach] = useState('');
  const [text, setText] = useState('');
  const [coachDialog, setCoachDialog] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCoach(coachId ?? '');
    setText(note ?? '');
  }, [open, coachId, note]);

  // Тренер события мог уйти в архив — оставить его в выборе, чтобы не сбросить молча
  const options = [{ value: '', label: 'Без тренера' }, ...coaches.map(c => ({ value: c.id, label: c.name }))];

  const confirm = () => {
    if (save.isPending) return false;
    save.mutate(
      { id: eventId, coachId: coach || null, note: text.trim() || null },
      {
        onSuccess: () => {
          toast('Тренер и заметка сохранены');
          onClose();
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  return (
    <>
      <Dialog open={open && !coachDialog} onClose={onClose} title="Тренер и заметка" description="Игроки увидят их в расписании и на странице тренировки." confirmLabel="Сохранить" onConfirm={confirm} size="md">
        <div className={styles.fields}>
          <Select
            label="Тренер"
            icon="user"
            options={coachId && !coaches.some(c => c.id === coachId) && coach === coachId ? [...options, { value: coachId, label: 'Тренер в архиве' }] : options}
            value={coach}
            onChange={setCoach}
            action={{ label: 'Добавить тренера', onSelect: () => setCoachDialog(true) }}
          />
          <TextArea
            label="Заметка для игроков"
            rows={3}
            maxLength={300}
            showCount
            value={text}
            onChange={e => setText(e.target.value)}
            hint="Что взять, как пройти, формат"
          />
        </div>
      </Dialog>
      <CoachDialog open={coachDialog} onClose={() => setCoachDialog(false)} onSaved={c => setCoach(c.id)} orgId={orgId} />
    </>
  );
}
