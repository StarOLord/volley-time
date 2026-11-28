'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@volley/design-system';
import { CabinetPage } from './_components/CabinetPage/CabinetPage';
import { CABINET_ROUTES } from './routes';
import { dashboardTitle } from './_dashboard/dashboard.data';
import { KpiTiles } from './_dashboard/KpiTiles';
import { TodayTasks } from './_dashboard/TodayTasks';
import { WeekPanel } from './_dashboard/WeekPanel';
import { AccessNotice } from './_components/AccessNotice/AccessNotice';
import styles from './_dashboard/Dashboard.module.css';

/** Обзор кабинета (решение 27.11.2026, pages/cabinet.md → «Обзор»): четыре плитки-цифры, «N дел на сегодня»
 *  (оплаты, возвраты, заявки, долги, абонементы — закрываются в строке) и неделя с тренировками по дням.
 *  На широком экране страница не прокручивается — прокрутка внутри «Дел». */
export default function DashboardPage() {
  const router = useRouter();
  return (
    <CabinetPage
      title={dashboardTitle()}
      actions={
        <Button
          variant="primary"
          icon="plus"
          href={CABINET_ROUTES.eventNew}
          onClick={e => {
            e.preventDefault();
            router.push(CABINET_ROUTES.eventNew);
          }}
        >
          Новая тренировка
        </Button>
      }
    >
      <div className={styles.page}>
        <AccessNotice className={styles.notice} />
        <KpiTiles />
        <div className={styles.main}>
          <TodayTasks />
          <WeekPanel />
        </div>
      </div>
    </CabinetPage>
  );
}
