import styles from './OrDivider.module.css';

/** Разделитель «или» между способами входа. */
export function OrDivider({ label = 'или' }: { label?: string }) {
  return (
    <div className={styles.divider} role="separator" aria-label={label}>
      <span className={styles.line} />
      <span className={styles.label} aria-hidden>{label}</span>
      <span className={styles.line} />
    </div>
  );
}
