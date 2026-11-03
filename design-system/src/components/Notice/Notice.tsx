import type { HTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './Notice.module.css';

export type NoticeTone = 'cool' | 'grass' | 'amber' | 'rose';

export interface NoticeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Что случилось — одна строка: «Бесплатный период до 14 ноября». */
  title: ReactNode;
  /** Что дальше — одна-две фразы. */
  children?: ReactNode;
  /** Иконка слева, по смыслу сообщения. */
  icon: IconName;
  /** cool — сведения; grass — успех, всё включено; amber — нужно действие; rose — ошибка, отказ, блокировка. */
  tone?: NoticeTone;
  /** Кнопки (Button sm) — справа, на узком экране переносятся под текст. */
  actions?: ReactNode;
}

/** Баннер-пояснение Volley Time: что случилось и что дальше — над формой или над содержимым страницы.
 *  rose объявляется сразу (role="alert"), остальные тона — вежливо (role="status"). */
export function Notice({ title, children, icon, tone = 'cool', actions, className, ...rest }: NoticeProps) {
  return (
    <div
      role={tone === 'rose' ? 'alert' : 'status'}
      className={[styles.notice, styles[tone], className].filter(Boolean).join(' ')}
      {...rest}
    >
      <Icon name={icon} size={18} strokeWidth={2} className={styles.icon} aria-hidden />
      <div className={styles.body}>
        <div className={styles.title}>{title}</div>
        {children ? <div className={styles.text}>{children}</div> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
