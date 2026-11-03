import { Card, Chip, Divider, Menu, Numeral, type MenuEntry } from '@volley/design-system';
import { cx } from '../../../../_components/cx';
import { byn, plural } from '../../../cabinet.data';
import { perSession, validLabel, type Plan } from '../../plans.data';
import styles from './PlanCard.module.css';

type PlanCardData = Pick<Plan, 'name' | 'sessions' | 'price' | 'valid' | 'status' | 'popular'> & { sold?: number };

interface PlanCardProps {
  plan: PlanCardData;
  /** Меню действий «⋯» (в превью формы — без меню). */
  menu?: MenuEntry[];
  /** Только раскладка. */
  className?: string;
}

const STATUS = {
  sale: <Chip tone="grass" dot>в продаже</Chip>,
  hidden: <Chip>скрыт</Chip>,
  draft: <Chip tone="amber">черновик</Chip>,
};

/** Карточка плана абонемента (WebPlans / превью WebPlanCreate): число сессий, название, цена,
 *  цена сессии и срок, статус и продажи. «Популярный» — бейдж и рамка; черновик — ч/б. */
export function PlanCard({ plan, menu, className }: PlanCardProps) {
  const per = perSession(plan);
  const draft = plan.status === 'draft';
  return (
    <Card
      as="article"
      variant="paper"
      outline={plan.popular ? 'ink' : undefined}
      aria-label={plan.name}
      className={cx(styles.card, draft && styles.draft, className)}
    >
      {plan.popular ? (
        <Chip tone="solid" className={styles.badge}>
          Популярный
        </Chip>
      ) : null}
      <div className={styles.head}>
        <Numeral size="3xl">{plan.sessions ?? '∞'}</Numeral>
        {menu ? <Menu items={menu} label={`Действия: ${plan.name}`} /> : null}
      </div>
      <div className={styles.name}>{plan.name}</div>
      <Divider className={styles.divider} />
      <Numeral size="xl">{`${plan.price} Br`}</Numeral>
      <div className={styles.meta}>
        {per ? `${byn(per)}/сессия · ` : ''}
        {validLabel(plan.valid)}
      </div>
      <div className={styles.chips}>
        {STATUS[plan.status]}
        {!draft && plan.sold !== undefined ? <Chip>{`${plan.sold} ${plural(plan.sold, ['продажа', 'продажи', 'продаж'])}`}</Chip> : null}
      </div>
    </Card>
  );
}
