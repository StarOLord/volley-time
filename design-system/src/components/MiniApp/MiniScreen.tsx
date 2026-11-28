'use client';

import { useRef, type HTMLAttributes, type ReactNode } from 'react';
import { useUnderFade } from '../../internal/underFade';
import styles from './MiniApp.module.css';

export interface MiniScreenProps extends HTMLAttributes<HTMLDivElement> {
  /** Шапка экрана — MiniHeader. Остаётся на месте, тело прокручивается под ней. */
  header?: ReactNode;
  /** Нижняя панель действия («Купить», форма): белая полоса на всю ширину под телом. */
  footer?: ReactNode;
  /** Парящая кнопка действия (Button lg fullWidth): над телом, как таб-бар, с синей тенью --vt-shadow-cta;
   *  контент под ней растворяется в холсте, пока не долистали до конца. Экран события: «Записаться», «Оплатить». */
  floatingFooter?: ReactNode;
  /** Таб-бар разделов — TabBar. Парит над телом; тело получает отступ снизу. */
  tabBar?: ReactNode;
  /** Поля тела: 16 по бокам (по умолчанию) или none — экран раскладывает себя сам. */
  padding?: 'md' | 'none';
  /** Тело экрана. */
  children?: ReactNode;
}

/** Парящая кнопка действия: слой растворения и сама кнопка — соседи тела, как у TabBar. */
function FloatingFooter({ children }: { children: ReactNode }) {
  const fadeRef = useRef<HTMLDivElement>(null);
  const under = useUnderFade(fadeRef);
  return (
    <>
      <div ref={fadeRef} className={[styles.tabFade, under ? styles.tabFadeOn : ''].filter(Boolean).join(' ')} aria-hidden />
      <div className={styles.floatFooter}>{children}</div>
    </>
  );
}

/** Экран Mini App: шапка, прокручиваемое тело на сером холсте, нижняя панель действия, парящая кнопка или таб-бар.
 *  Холст — --vt-bone (схема продуктовых экранов): контролы на нём белые, панели — Card variant="paper". */
export function MiniScreen({ header, footer, floatingFooter, tabBar, padding = 'md', children, className, ...rest }: MiniScreenProps) {
  return (
    <div className={[styles.mini, className].filter(Boolean).join(' ')} {...rest}>
      {header}
      <div
        className={[
          styles.body,
          padding === 'md' ? styles.bodyPad : '',
          padding === 'md' && !header ? styles.bodyBare : '',
          tabBar || floatingFooter ? styles.bodyTabbed : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
      {floatingFooter ? <FloatingFooter>{floatingFooter}</FloatingFooter> : null}
      {tabBar}
    </div>
  );
}
