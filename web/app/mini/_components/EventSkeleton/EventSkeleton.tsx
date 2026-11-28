'use client';

import { Card, Skeleton, SkeletonGroup } from '@volley/design-system';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';
import styles from './EventSkeleton.module.css';

/** Болванка экрана события (игрок и организатор): факты плитками 2 × 2, как EventFacts, и состав строками. */
export function EventSkeleton() {
  return (
    <SkeletonGroup label="Загружаем событие">
      <div className={styles.grid}>
        {[0, 1, 2, 3].map(i => (
          <Card key={i} variant="paper" className={styles.tile}>
            <Skeleton size="xs" width="50%" />
            <Skeleton width={i % 2 ? '60%' : '75%'} />
            <Skeleton size="sm" width="45%" />
          </Card>
        ))}
      </div>
      <ListSkeleton rows={4} className={styles.list} />
    </SkeletonGroup>
  );
}
