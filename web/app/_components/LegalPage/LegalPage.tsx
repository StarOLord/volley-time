'use client';

import type { ReactNode } from 'react';
import { Card, Heading } from '@volley/design-system';
import { PublicShell } from '../../clubs/_components/PublicShell/PublicShell';
import styles from '../../Landing.module.css';
import ls from './LegalPage.module.css';

export type LegalBlock = { p: string } | { list: string[] } | { terms: [string, string][] };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

interface LegalPageProps {
  /** Заголовок `display-4`; перенос строки — `<br />`. */
  title: ReactNode;
  /** Дата редакции, например «16 октября 2026 г.». */
  edition: string;
  sections: LegalSection[];
  /** Подпись оглавления для скринридера. */
  tocLabel: string;
}

function Block({ block }: { block: LegalBlock }) {
  if ('p' in block) return <p className={ls.p}>{block.p}</p>;
  if ('list' in block)
    return (
      <ul className={ls.list}>
        {block.list.map(item => <li key={item}>{item}</li>)}
      </ul>
    );
  return (
    <dl className={ls.terms}>
      {block.terms.map(([term, text]) => (
        <div key={term} className={ls.term}>
          <dt>{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Юридический документ (политика конфиденциальности, условия использования): оглавление слева
 *  (на узком экране — над текстом), разделы — на серой панели. Без шапки: страницы открываются
 *  с лендингов и со входа в новой вкладке, навигация по сайту здесь не нужна. */
export function LegalPage({ title, edition, sections, tocLabel }: LegalPageProps) {
  return (
    <PublicShell nav={false}>
      <section className={ls.head}>
        <div className={styles.wrap}>
          <Heading as="h1" size="display-4">{title}</Heading>
          <p className={ls.edition}>Редакция от {edition}</p>
        </div>
      </section>
      <section className={ls.body}>
        <div className={`${styles.wrap} ${ls.layout}`}>
          <nav aria-label={tocLabel} className={ls.toc}>
            {sections.map(s => (
              <a key={s.id} href={`#${s.id}`} className={ls.tocLink}>{s.title}</a>
            ))}
          </nav>
          <Card variant="tone" radius="block" className={ls.article}>
            {sections.map(s => (
              <section key={s.id} id={s.id} className={ls.section}>
                <Heading as="h2" size="xl" font="body">{s.title}</Heading>
                {s.blocks.map((b, i) => <Block key={i} block={b} />)}
              </section>
            ))}
          </Card>
        </div>
      </section>
    </PublicShell>
  );
}
