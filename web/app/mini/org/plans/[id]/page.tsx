'use client';

import { useParams } from 'next/navigation';
import { Card, EmptyState } from '@volley/design-system';
import { useCurrentOrgId } from '../../../../cabinet/org.store';
import { planFromDto } from '../../../../cabinet/plans/plans.data';
import { usePlans } from '../../../../_lib/api/money';
import { MiniPage } from '../../../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../../../routes';
import { MiniPlanForm } from '../_components/MiniPlanForm/MiniPlanForm';
import styles from '../Plans.module.css';
import { TextSkeleton } from '../../../../_components/LoadingBlocks/LoadingBlocks';

/** Редактирование плана абонемента: та же форма, что при создании, с заполненными полями. */
export default function OrgPlanEditPage() {
  const { id } = useParams<{ id: string }>();
  const plans = usePlans(useCurrentOrgId());
  const dto = plans.data?.find(p => p.id === id);
  if (dto) return <MiniPlanForm plan={planFromDto(dto)} />;
  return (
    <MiniPage title="План абонемента" back={MINI_ROUTES.orgPlans}>
      {plans.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="ticket" title="План не найден" description="Возможно, вы переключили организацию." />
        </Card>
      ) : (
        <Card variant="paper" className={styles.empty}>
          <TextSkeleton lines={4} label="Загружаем план" />
        </Card>
      )}
    </MiniPage>
  );
}
