import type { HTMLAttributes, ReactNode } from 'react';
import styles from './MiniApp.module.css';

export interface MiniScreenProps extends HTMLAttributes<HTMLDivElement> {
  /** Шапка экрана — MiniHeader. Остаётся на месте, тело прокручивается под ней. */
  header?: ReactNode;
  /** Нижняя панель действия («Записаться», «Купить»): белая полоса на всю ширину под телом. */
  footer?: ReactNode;
  /** Таб-бар разделов — TabBar. Парит над телом; тело получает отступ снизу. */
  tabBar?: ReactNode;
  /** Поля тела: 16 по бокам (по умолчанию) или none — экран раскладывает себя сам. */
  padding?: 'md' | 'none';
  /** Тело экрана. */
  children?: ReactNode;
}

/** Экран Mini App: шапка, прокручиваемое тело на сером холсте, нижняя панель действия или таб-бар.
 *  Холст — --vt-bone (схема продуктовых экранов): контролы на нём белые, панели — Card variant="paper". */
export function MiniScreen({ header, footer, tabBar, padding = 'md', children, className, ...rest }: MiniScreenProps) {
  return (
    <div className={[styles.mini, className].filter(Boolean).join(' ')} {...rest}>
      {header}
      <div
        className={[styles.body, padding === 'md' ? styles.bodyPad : '', tabBar ? styles.bodyTabbed : ''].filter(Boolean).join(' ')}
      >
        {children}
      </div>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
      {tabBar}
    </div>
  );
}
