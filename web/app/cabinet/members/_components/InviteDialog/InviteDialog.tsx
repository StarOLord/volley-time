'use client';

import { Button, Dialog } from '@volley/design-system';

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  /** Invite-ссылка группы (https://…); пока создаётся — undefined, кнопки неактивны. */
  link?: string;
  /** «Скопировать ссылку» — копирование и тост делает страница. */
  onCopy: () => void;
}

/** Окно «Пригласить игрока» (26.11.2026): ссылку не показываем — только два действия:
 *  скопировать её или переслать в Telegram. Окно-инструмент: без «Отмены», закрывается крестиком. */
export function InviteDialog({ open, onClose, link, onCopy }: InviteDialogProps) {
  const share = link ? `https://t.me/share/url?url=${encodeURIComponent(link)}` : undefined;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      closeButton
      title="Пригласить игрока"
      description="Отправьте ссылку игроку или в чат группы: по ней он откроет MiniApp и сразу попадёт в группу — без заявки."
      actions={
        <>
          <Button variant="ghost" icon="copy" disabled={!link} onClick={onCopy}>
            Скопировать ссылку
          </Button>
          <Button variant="telegram" icon="tg" href={share} target="_blank" rel="noreferrer" disabled={!link}>
            Отправить в Telegram
          </Button>
        </>
      }
    />
  );
}
