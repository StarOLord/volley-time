'use client';

import { Button, Card, EmptyState } from '@volley/design-system';
import { CabinetPage } from '../../_components/CabinetPage/CabinetPage';
import { usePlans } from '../../../_lib/api/money';
import { useCurrentOrgId } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import { PlanForm } from '../_components/PlanForm/PlanForm';
import { planFromDto } from '../plans.data';

/** Редактирование плана абонемента: та же форма, что и при создании, с заполненными полями. */
export default function PlanEditPage({ params }: { params: { id: string } }) {
  const plans = usePlans(useCurrentOrgId());
  const dto = plans.data?.find(p => p.id === params.id);
  if (dto) return <PlanForm plan={planFromDto(dto)} />;
  return (
    <CabinetPage back={{ href: CABINET_ROUTES.plans, label: 'К абонементам' }} title="План абонемента">
      {plans.data ? (
        <Card variant="paper">
          <EmptyState icon="ticket" title="План не найден" actions={<Button size="sm" href={CABINET_ROUTES.plans}>К абонементам</Button>} />
        </Card>
      ) : null}
    </CabinetPage>
  );
}
