import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import styles from './InviteQr.module.css';

interface InviteQrProps {
  /** Что зашифровать — invite-ссылка группы. */
  value: string;
  /** Подпись для скринридера. */
  label?: string;
}

/** QR-код invite-ссылки в окне «Пригласить игрока». Матрица модулей — одним SVG-путём, цвета — токены:
 *  тёмные модули `--vt-ink` на белой подложке `--vt-paper` (с тихой зоной в 4 модуля, как требует стандарт). */
export function InviteQr({ value, label = 'QR-код приглашения' }: InviteQrProps) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { size: n + 8, path: d };
  }, [value]);

  return (
    <svg className={styles.qr} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} className={styles.bg} />
      <path d={path} className={styles.dots} />
    </svg>
  );
}
