import { Button, Caption, Card, Chip, Icon, Numeral } from '@volley/design-system';
import { CountUp } from '../_components/CountUp/CountUp';
import { Reveal } from '../_components/Reveal/Reveal';
import { LINKS, PRICING, byn } from '../landing.data';
import styles from '../Landing.module.css';
import { SectionHead } from './SectionHead';

/** Тарифы. Секция включается флагом PRICING_ENABLED (landing.data.ts); значение null —
    прочерк вместо числа. */
export function Pricing() {
  const notes = [
    PRICING.freeEvents === null ? 'Бесплатные события при регистрации' : `${PRICING.freeEvents} событий при регистрации`,
    'Без абонентской платы',
    'Деньги игроков идут напрямую вам',
  ];
  return (
    <section id="pricing" className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <SectionHead title={<>Платите за игры,<br />а не за подписку</>}>
          1 credit — одно опубликованное событие. Отменили событие до открытия записи — credit вернётся.
        </SectionHead>
        <div className={styles.plans}>
          {PRICING.plans.map((plan, i) => (
            <Reveal key={plan.id} as={Card} index={i} variant={plan.featured ? 'hero' : 'tone'} radius="block" className={styles.plan}>
              {plan.featured ? <Chip tone="accent" size="md" pill className={styles.planBadge}>Популярный</Chip> : null}
              <Caption tone={plan.featured ? 'onHero' : 'mute'} className={plan.featured ? styles.planCapFeatured : undefined}>
                {plan.name}
              </Caption>
              <Numeral as="div" size="8xl" className={styles.planEvents}>
                {plan.events === null ? '—' : <CountUp to={plan.events} />}
              </Numeral>
              <div className={`${styles.planPer} ${plan.featured ? styles.planPerOnHero : ''}`}>событий</div>
              <hr className={`${styles.planRule} ${plan.featured ? styles.planRuleOnHero : ''}`} />
              <Numeral as="div" size="5xl">{byn(plan.price)}</Numeral>
              <div className={`${styles.planPer} ${plan.featured ? styles.planPerOnHero : ''}`}>
                {byn(plan.perEvent, 2)} за событие
              </div>
              <Button variant={plan.featured ? 'accent' : 'ink'} size="lg" href={LINKS.start} className={styles.planCta}>
                Выбрать
              </Button>
            </Reveal>
          ))}
        </div>
        <Reveal className={styles.planNotes}>
          {notes.map(text => (
            <span key={text}>
              <Icon name="check" size={17} strokeWidth={2.4} className={styles.checkGrass} />
              {text}
            </span>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
