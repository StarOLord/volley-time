import styles from './SessionBar.module.css';

/** Сессии абонемента делениями: потраченные — тусклые, оставшиеся — яркие. Число рядом обязательно. */
export function SessionBar({ total, left, onHero, label }: { total: number; left: number; onHero?: boolean; label: string }) {
  return (
    <div className={[styles.bar, onHero ? styles.onHero : ''].filter(Boolean).join(' ')} role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < total - left ? styles.used : styles.left} />
      ))}
    </div>
  );
}
