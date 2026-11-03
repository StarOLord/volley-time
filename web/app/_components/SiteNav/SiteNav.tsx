'use client';

import { useEffect, useState } from 'react';
import { Button, Logo } from '@volley/design-system';
import { cx } from '../cx';
import styles from './SiteNav.module.css';

interface SiteNavProps {
  links: { href: string; label: string }[];
  /** Адрес кнопки «Войти»; не задан — кнопки нет (страницы для игроков). */
  loginHref?: string;
  /** Адрес главной кнопки. */
  startHref: string;
  /** Подпись главной кнопки. */
  startLabel?: string;
  /** Куда ведёт логотип: на лендинге — наверх страницы, на других страницах — на их главную. */
  logoHref?: string;
  /** Ссылка на текущую страницу (не якорь) — подсвечена всегда. */
  current?: string;
}

/** Шапка лендинга: липкая, с тенью после начала прокрутки и подсветкой
    пункта меню для секции, которая сейчас в середине экрана. */
export function SiteNav({ links, loginHref, startHref, startLabel = 'Создать группу', logoHref = '#top', current }: SiteNavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const io = new IntersectionObserver(
      entries => entries.forEach(e => { if (e.isIntersecting) setActive(`#${e.target.id}`); }),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    links.forEach(l => {
      if (!l.href.startsWith('#')) return;
      const section = document.getElementById(l.href.slice(1));
      if (section) io.observe(section);
    });
    return () => io.disconnect();
  }, [links]);

  return (
    <header className={cx(styles.nav, scrolled && styles.scrolled)}>
      <div className={styles.inner}>
        <Logo href={logoHref} />
        <nav className={styles.links}>
          {links.map(l => (
            <a key={l.href} href={l.href} aria-current={current === l.href ? 'page' : undefined} className={cx(styles.link, (active === l.href || current === l.href) && styles.on)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className={styles.cta}>
          {loginHref ? <Button variant="ghost" href={loginHref} className={styles.login}>Войти</Button> : null}
          <Button variant="ink" href={startHref}>{startLabel}</Button>
        </div>
      </div>
    </header>
  );
}
