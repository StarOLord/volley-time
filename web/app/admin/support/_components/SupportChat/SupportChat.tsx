'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { Icon } from '@volley/design-system';
import { supportFileUrl, type SupportMessage } from '../../../../_lib/api/admin';
import { dayLabel, zoned } from '../../../../_lib/api/format';
import { ATTACHMENT_LABEL, sizeLabel } from '../../../admin.data';
import styles from './SupportChat.module.css';

/** Вложение: фото и стикер — картинкой, видео и звук — плеером, остальное — ссылкой на файл.
 *  Картинка не загрузилась (Telegram не отдал файл) — ссылкой с пометкой. */
function Attachment({ m }: { m: SupportMessage }) {
  const a = m.attachment!;
  const url = supportFileUrl(m.id);
  const label = a.name ?? ATTACHMENT_LABEL[a.kind];
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className={styles.file}>
        <Icon name="paperclip" size={16} />
        <span className={styles.fileName}>{label}</span>
        <span className={styles.fileSize}>не загрузилось</span>
      </a>
    );
  }
  if (a.kind === 'photo' || (a.kind === 'sticker' && a.mime === 'image/webp')) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className={styles.photoLink}>
        <img src={url} alt={label} loading="lazy" className={styles.photo} onError={() => setBroken(true)} />
      </a>
    );
  }
  if (a.kind === 'video' || a.kind === 'video_note' || a.kind === 'animation') return <video src={url} controls preload="metadata" className={styles.media} />;
  if (a.kind === 'voice' || a.kind === 'audio') return <audio src={url} controls preload="metadata" className={styles.audio} />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={styles.file}>
      <Icon name="paperclip" size={16} />
      <span className={styles.fileName}>{label}</span>
      {a.size ? <span className={styles.fileSize}>{sizeLabel(a.size)}</span> : null}
    </a>
  );
}

function Bubble({ m }: { m: SupportMessage }) {
  const side = m.kind === 'user' ? styles.in : m.kind === 'agent' ? styles.out : styles.note;
  return (
    <div className={[styles.row, m.kind === 'user' ? styles.left : styles.right].join(' ')}>
      <div className={[styles.bubble, side, m.error ? styles.failed : ''].join(' ')}>
        {m.kind === 'note' ? <span className={styles.noteLabel}>Заметка · видят только админы</span> : null}
        {m.attachment ? <Attachment m={m} /> : null}
        {m.text ? <p className={styles.text}>{m.text}</p> : null}
        <span className={styles.meta}>
          {m.kind !== 'user' && m.author ? `${m.author.name} · ` : ''}
          {zoned(m.createdAt).time}
        </span>
      </div>
      {m.error ? <span className={styles.error}>Не доставлено: {m.error}</span> : null}
    </div>
  );
}

/** Переписка обращения: разделители дней, «открыл поддержку: …», пузыри. Новое сообщение — прокрутка вниз. */
export function SupportChat({ messages }: { messages: SupportMessage[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  let day = '';
  return (
    <div ref={ref} className={styles.scroll} role="log" aria-label="Переписка" aria-live="polite">
      {messages.map(m => {
        const key = zoned(m.createdAt).key;
        const newDay = key !== day;
        day = key;
        return (
          <Fragment key={m.id}>
            {newDay ? <div className={styles.system}>{dayLabel(m.createdAt)}</div> : null}
            {m.source ? <div className={styles.system}>Открыл поддержку: {m.source}</div> : null}
            <Bubble m={m} />
          </Fragment>
        );
      })}
    </div>
  );
}
