import { Card, Icon } from '@volley/design-system';
import { Reveal } from '../Reveal/Reveal';
import styles from './Faq.module.css';

interface FaqProps {
  items: { q: string; a: string }[];
}

/** Список вопросов-ответов: раскрывается по одному клику, первый открыт. */
export function Faq({ items }: FaqProps) {
  return (
    <div>
      {items.map((item, i) => (
        <Reveal key={item.q} as={Card} index={i} className={styles.item}>
          <details open={i === 0}>
            <summary className={styles.q}>
              {item.q}
              <i className={styles.sign}>
                <Icon name="plus" size={16} strokeWidth={2} />
              </i>
            </summary>
            <p className={styles.a}>{item.a}</p>
          </details>
        </Reveal>
      ))}
    </div>
  );
}
