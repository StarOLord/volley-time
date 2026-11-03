import { Heading } from '@volley/design-system';
import { Faq } from '../_components/Faq/Faq';
import { Reveal } from '../_components/Reveal/Reveal';
import { FAQ, LINKS } from '../landing.data';
import styles from '../Landing.module.css';

/** Вопросы: заголовок и контакт поддержки слева, список справа. По умолчанию — вопросы организаторов. */
export function FaqSection({ items = FAQ, help = LINKS.help }: { items?: { q: string; a: string }[]; help?: string }) {
  return (
    <section id="faq" className={`${styles.section} ${styles.tight}`}>
      <div className={`${styles.wrap} ${styles.faq}`}>
        <Reveal>
          <Heading size="display-4">Частые<br />вопросы</Heading>
          <p className={styles.faqNote}>
            Не нашли ответ? Напишите в{' '}
            <a href={help} target="_blank" rel="noreferrer" className={styles.link}>
              поддержку
            </a>
            , отвечаем в течение дня.
          </p>
        </Reveal>
        <Faq items={items} />
      </div>
    </section>
  );
}
