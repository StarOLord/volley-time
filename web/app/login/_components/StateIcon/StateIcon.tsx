import { Icon, type IconName } from '@volley/design-system';
import { cx } from '../../../_components/cx';
import styles from './StateIcon.module.css';

/** Иконка состояния экрана Mini App в мягкой плашке 60px. */
export function StateIcon({ icon, tone, className }: { icon: IconName; tone: 'rose' | 'amber'; className?: string }) {
  return (
    <span className={cx(styles.tile, styles[tone], className)} aria-hidden>
      <Icon name={icon} size={26} strokeWidth={2} />
    </span>
  );
}
