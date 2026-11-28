'use client';

import { Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, ChipButton, EmptyState, Select, Table, type TableColumn } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useAudit, type AuditItem } from '../../_lib/api/admin';
import { AdminPage } from '../_components/AdminPage/AdminPage';
import { AUDIT_ACTION, AUDIT_FILTERS, dateTimeLabel } from '../admin.data';
import styles from '../Admin.module.css';

export default function AdminAuditPage() {
  return (
    <Suspense>
      <AdminAudit />
    </Suspense>
  );
}

/** «days: 30 · until: …» — данные записи журнала в одну строку. */
const dataText = (d: Record<string, unknown>) =>
  Object.entries(d)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');

/** Журнал действий — GET /admin/audit: фильтры по действию (префикс), организации и автору — в адресе
 *  (?action=admin.&org=<id>&actor=<id>); порции по 50 по nextBefore — догружаются, когда открыта последняя страница таблицы. */
function AdminAudit() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filter = { action: params.get('action') ?? '', orgId: params.get('org') ?? '', actorId: params.get('actor') ?? '' };
  const setParam = (k: 'action' | 'org' | 'actor', v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v) next.set(k, v);
    else next.delete(k);
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  const audit = useAudit(filter);
  const rows = audit.data?.pages.flatMap(p => p.items) ?? [];
  const orgName = filter.orgId ? rows.find(r => r.org?.id === filter.orgId)?.org?.name ?? 'организация' : '';
  const actorName = filter.actorId ? rows.find(r => r.actor?.id === filter.actorId)?.actor?.name ?? 'пользователь' : '';

  const columns: TableColumn<AuditItem>[] = [
    { key: 'at', header: 'Когда', width: '150px', render: r => <span className={styles.muted}>{dateTimeLabel(r.at)}</span> },
    {
      key: 'action',
      header: 'Действие',
      width: '1.6fr',
      render: r => (
        <div className={styles.cell}>
          <span className={styles.name}>{AUDIT_ACTION[r.action] ?? r.action}</span>
          {Object.keys(r.data).length ? <span className={styles.data}>{dataText(r.data)}</span> : null}
        </div>
      ),
    },
    {
      key: 'org',
      header: 'Организация',
      width: '1.2fr',
      render: r =>
        r.org ? (
          <Button variant="ghost" size="sm" onClick={() => setParam('org', r.org!.id)} aria-label={`Только «${r.org.name}»`}>
            {r.org.name}
          </Button>
        ) : (
          <span className={styles.muted}>платформа</span>
        ),
    },
    {
      key: 'actor',
      header: 'Кто',
      width: '1.2fr',
      render: r =>
        r.actor ? (
          <Button variant="ghost" size="sm" onClick={() => setParam('actor', r.actor!.id)} aria-label={`Только действия: ${r.actor.name}`}>
            {r.actor.name}
          </Button>
        ) : (
          <span className={styles.muted}>система</span>
        ),
    },
  ];

  return (
    <AdminPage fill title="Журнал" sub="Действия организаторов, игроков и админов">
      {audit.error && !audit.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="clock"
            tone="rose"
            title="Не удалось загрузить журнал"
            description={errorText(audit.error)}
            actions={
              <Button size="sm" onClick={() => void audit.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <Table
            variant="paper"
            aria-label="Журнал действий"
            columns={columns}
            rows={rows}
            rowKey={r => r.id}
            loading={audit.isLoading}
            empty={'Записей нет'}
            minWidth={820}
            toolbar={
              <div className={styles.filters}>
                <Select
                  size="sm"
                  aria-label="Действие"
                  options={AUDIT_FILTERS}
                  value={filter.action}
                  onChange={v => setParam('action', v)}
                  className={styles.select}
                />
                {filter.orgId ? (
                  <ChipButton size="md" selected onClick={() => setParam('org', '')} aria-label="Снять фильтр по организации">
                    {orgName} ✕
                  </ChipButton>
                ) : null}
                {filter.actorId ? (
                  <ChipButton size="md" selected onClick={() => setParam('actor', '')} aria-label="Снять фильтр по автору">
                    {actorName} ✕
                  </ChipButton>
                ) : null}
              </div>
            }
            search={{ text: r => `${AUDIT_ACTION[r.action] ?? r.action} ${r.actor?.name ?? ''} ${r.org?.name ?? ''} ${dataText(r.data)}` }}
            pageSize="fill"
            // Журнал с курсором: дошли до последней загруженной страницы — догружаем следующую порцию
            onLastPage={() => (audit.hasNextPage && !audit.isFetchingNextPage ? void audit.fetchNextPage() : undefined)}
          />
        </>
      )}
    </AdminPage>
  );
}
