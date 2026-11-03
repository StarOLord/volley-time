import type { ReactNode } from 'react';
import { Card, Logo } from '@volley/design-system';
import { cx } from '../../../_components/cx';
import { AUTH_LINKS } from '../../login.data';
import styles from './AuthShell.module.css';

interface AuthShellProps {
  children: ReactNode;
  /** Логотип ведёт на лендинг. В иллюстрации (доска состояний) — без ссылки. */
  logoHref?: string;
  /** Иллюстрация (доска состояний): без ориентира <main>, логотип без ссылки. */
  illustration?: boolean;
  className?: string;
}

/** Оболочка экрана входа веб-кабинета: серый фон, колонка 360px на белой карточке —
 *  логотип по центру сверху, ссылки «Помощь» (поддержка в боте) и «Условия» (/terms) по центру снизу, обе — в новой вкладке.
 *  Инвертированная схема продуктовых экранов (STYLE_GUIDE.md → «Продуктовые экраны»), ⚑ в макете нет. */
export function AuthShell({ children, logoHref, illustration, className }: AuthShellProps) {
  const Main = illustration ? 'div' : 'main';
  return (
    <div className={cx(styles.shell, className)}>
      <Main className={styles.main}>
        <div className={styles.col}>
          <Card variant="paper" radius="block" className={styles.card}>
            <div className={styles.logo}>
              <Logo href={illustration ? undefined : logoHref} />
            </div>
            {children}
            <nav className={styles.links} aria-label="Справка">
              <a href={AUTH_LINKS.help} target="_blank" rel="noopener noreferrer" className={styles.link}>Помощь</a>
              <a href={AUTH_LINKS.terms} target="_blank" rel="noopener noreferrer" className={styles.link}>Условия</a>
            </nav>
          </Card>
        </div>
      </Main>
    </div>
  );
}
