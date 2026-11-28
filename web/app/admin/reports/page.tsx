'use client';

import { useState } from 'react';
import { Button, Card, Chip, Dialog, EmptyState, Segmented, Table, TextArea, useConfirm, useToast, type TableColumn } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useAdminAction, useAdminReports, type ClubReport, type ReportDecision, type ReportStatus } from '../../_lib/api/admin';
import { AdminPage } from '../_components/AdminPage/AdminPage';
import { dateTimeLabel } from '../admin.data';
import styles from '../Admin.module.css';

const STATUS: { value: ReportStatus; label: string }[] = [
  { value: 'open', label: 'Открытые' },
  { value: 'resolved', label: 'Приняты меры' },
  { value: 'dismissed', label: 'Отклонены' },
  { value: 'all', label: 'Все' },
];
const REASON: Record<ClubReport['reason'], string> = { fake: 'фейк', scam: 'мошенничество', offensive: 'оскорбительное', other: 'другое' };
const DECISION = {
  hidden: { label: 'скрыта из каталога', tone: 'amber' },
  blocked: { label: 'заблокирована', tone: 'rose' },
  dismissed: { label: 'отклонена', tone: 'neutral' },
} as const;

/** Жалобы на группы — GET /admin/reports (постмодерация каталога). Админ смотрит страницу группы и решает:
 *  скрыть из каталога (страница по ссылке работает), заблокировать группу или отклонить жалобу.
 *  Решение по группе закрывает все её открытые жалобы. Вернуть группу в каталог — на странице «Организации». */
export default function AdminReportsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<ReportStatus>('open');
  const list = useAdminReports(status);
  const act = useAdminAction();
  const rows = list.data ?? [];
  const [deciding, setDeciding] = useState<{ report: ClubReport; decision: 'hidden' | 'blocked' } | null>(null);
  const [reason, setReason] = useState('');

  const resolve = (r: ClubReport, decision: ReportDecision, why: string | null) =>
    act.mutate(
      { kind: 'resolveReport', reportId: r.id, decision, reason: why },
      {
        onSuccess: () =>
          toast(decision === 'dismissed' ? 'Жалоба отклонена' : `«${r.org.name}» ${decision === 'hidden' ? 'скрыта из каталога' : 'заблокирована'}`),
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );

  const dismiss = async (r: ClubReport) => {
    const ok = await confirm({ title: 'Отклонить жалобу?', description: `Нарушений нет — «${r.org.name}» остаётся в каталоге.`, confirmLabel: 'Отклонить' });
    if (ok) resolve(r, 'dismissed', null);
  };

  const decide = (r: ClubReport, decision: 'hidden' | 'blocked') => {
    setReason('');
    setDeciding({ report: r, decision });
  };

  const submitDecision = () => {
    if (!deciding) return false;
    resolve(deciding.report, deciding.decision, reason.trim() || null);
    return true;
  };

  const columns: TableColumn<ClubReport>[] = [
    {
      key: 'org',
      header: 'Группа',
      width: '1.5fr',
      render: r => (
        <div className={styles.cell}>
          <a href={`/${r.org.slug}`} target="_blank" rel="noreferrer" className={styles.name}>
            {r.org.name}
          </a>
          <span className={styles.muted}>
            {r.org.city} · /{r.org.slug}
            {r.org.openReports > 1 ? ` · ${r.org.openReports} жалобы` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Жалоба',
      width: '2fr',
      render: r => (
        <div className={styles.cell}>
          <Chip tone={r.reason === 'scam' ? 'rose' : 'amber'}>{REASON[r.reason]}</Chip>
          {r.comment ? <span className={styles.muted}>{r.comment}</span> : null}
        </div>
      ),
    },
    {
      key: 'from',
      header: 'От кого',
      width: '1.2fr',
      render: r => (
        <div className={styles.cell}>
          <span>{r.reporter.name}</span>
          <span className={styles.muted}>
            {r.reporter.tg ? `@${r.reporter.tg} · ` : ''}
            {dateTimeLabel(r.createdAt)}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '300px',
      align: 'right',
      render: r =>
        r.status === 'open' ? (
          <div className={styles.actions}>
            <Button size="sm" onClick={() => decide(r, 'hidden')} disabled={act.isPending}>
              Скрыть
            </Button>
            <Button size="sm" variant="ghost" onClick={() => decide(r, 'blocked')} disabled={act.isPending}>
              Заблокировать
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void dismiss(r)} disabled={act.isPending}>
              Отклонить
            </Button>
          </div>
        ) : r.decision ? (
          <div className={styles.cell}>
            <Chip tone={DECISION[r.decision].tone}>{DECISION[r.decision].label}</Chip>
            {r.decidedAt ? <span className={styles.muted}>{dateTimeLabel(r.decidedAt)}</span> : null}
          </div>
        ) : null,
    },
  ];

  return (
    <AdminPage fill title="Жалобы" sub="Группы из каталога: проверьте страницу и примите решение">
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="flag"
            tone="rose"
            title="Не удалось загрузить жалобы"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : (
        <Table
          variant="paper"
          aria-label="Жалобы на группы"
          columns={columns}
          rows={rows}
          rowKey={r => r.id}
          dimRow={r => r.status === 'dismissed'}
          loading={list.isLoading}
          empty={status === 'open' ? 'Открытых жалоб нет' : 'Жалоб нет'}
          minWidth={960}
          toolbar={<Segmented aria-label="Статус жалоб" options={STATUS} value={status} onChange={v => setStatus(v as ReportStatus)} />}
          search={{ text: r => `${r.org.name} ${r.org.slug} ${r.comment ?? ''}` }}
          pageSize="fill"
        />
      )}

      <Dialog
        open={!!deciding}
        onClose={() => setDeciding(null)}
        title={deciding?.decision === 'blocked' ? `Заблокировать «${deciding?.report.org.name}»?` : `Скрыть «${deciding?.report.org.name}» из каталога?`}
        description={
          deciding?.decision === 'blocked'
            ? 'Страница группы и вступление станут недоступны, организатор увидит блокировку в кабинете. Все жалобы на группу закроются.'
            : 'Группа пропадёт из каталога, страница по ссылке и запись игроков продолжат работать. Все жалобы на группу закроются.'
        }
        confirmLabel={deciding?.decision === 'blocked' ? 'Заблокировать' : 'Скрыть'}
        danger={deciding?.decision === 'blocked'}
        onConfirm={submitDecision}
      >
        <TextArea label="Причина (видна админам)" maxLength={300} rows={2} value={reason} onChange={e => setReason(e.target.value)} />
      </Dialog>
    </AdminPage>
  );
}
