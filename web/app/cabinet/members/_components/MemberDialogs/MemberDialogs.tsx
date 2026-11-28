'use client';

import { useEffect, useId, useState } from 'react';
import { Avatar, Button, Dialog, Icon, List, ListRow, Notice, Select, type IconName } from '@volley/design-system';
import { plural } from '../../../cabinet.data';
import { ROLE_LABEL, type Member } from '../../members.data';
import styles from './MemberDialogs.module.css';

/** Игрок, над которым действие: строка на серой плашке — фото / монограмма, имя, ник и роль. */
export function MemberSummary({ member }: { member: Member }) {
  return (
    <List variant="tone">
      <ListRow
        size="sm"
        lead={
          <Avatar size="md" tone={member.tone} src={member.photo} aria-hidden>
            {member.init}
          </Avatar>
        }
        title={member.name}
        sub={[member.tg ? `@${member.tg}` : null, member.status === 'request' ? 'заявка' : ROLE_LABEL[member.role]].filter(Boolean).join(' · ')}
      />
    </List>
  );
}

/** Последствия действия — короткий список с иконками. */
function Facts({ items }: { items: { icon: IconName; text: string }[] }) {
  return (
    <ul className={styles.facts}>
      {items.map(f => (
        <li key={f.text} className={styles.fact}>
          <Icon name={f.icon} size={16} className={styles.factIcon} aria-hidden />
          <span>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}

export type MemberConfirmKind = 'block' | 'remove' | 'decline';

const CONFIRM: Record<MemberConfirmKind, { title: string; label: string; facts: { icon: IconName; text: string }[] }> = {
  block: {
    title: 'Заблокировать игрока?',
    label: 'Заблокировать',
    facts: [
      { icon: 'ban', text: 'Не сможет вступить снова — ни со страницы группы, ни по ссылке-приглашению.' },
      { icon: 'bell', text: 'Перестанет видеть события группы и получать уведомления.' },
      { icon: 'check', text: 'Разблокировать можно во вкладке «Заблокированы».' },
    ],
  },
  decline: {
    title: 'Отклонить заявку?',
    label: 'Отклонить',
    facts: [
      { icon: 'send', text: 'Игрок получит в Telegram сообщение, что заявка отклонена.' },
      { icon: 'link', text: 'Сможет подать заявку снова или вступить по ссылке-приглашению.' },
    ],
  },
  remove: {
    title: 'Удалить из группы?',
    label: 'Удалить',
    facts: [
      { icon: 'bell', text: 'Перестанет видеть события группы и получать уведомления.' },
      { icon: 'link', text: 'Сможет вернуться по ссылке-приглашению или подать заявку снова.' },
    ],
  },
};

interface MemberConfirmDialogProps {
  /** Что подтверждаем; null — окно закрыто. */
  kind: MemberConfirmKind | null;
  member: Member | null;
  onClose: () => void;
  onConfirm: () => void;
}

/** Подтверждение блокировки / удаления игрока / отклонения заявки (26.11.2026): кто — строкой с аватаром, что будет — списком. */
export function MemberConfirmDialog({ kind, member, onClose, onConfirm }: MemberConfirmDialogProps) {
  const c = kind ? CONFIRM[kind] : null;
  return (
    <Dialog open={Boolean(c && member)} onClose={onClose} danger title={c?.title} confirmLabel={c?.label} onConfirm={onConfirm}>
      {member && c ? (
        <div className={styles.stack}>
          <MemberSummary member={member} />
          <Facts items={c.facts} />
        </div>
      ) : null}
    </Dialog>
  );
}

/** План абонемента в окне начисления. */
export interface IssuePlan {
  id: string;
  name: string;
  /** Цена, Br. */
  price: number;
  /** Сессий; null — безлимит. */
  sessions: number | null;
  /** Срок, дней; null — без срока. */
  valid: number | null;
}

const brText = (n: number) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} Br`;
const termText = (p: IssuePlan) =>
  [
    p.sessions ? `${p.sessions} ${plural(p.sessions, ['сессия', 'сессии', 'сессий'])}` : 'безлимит',
    p.valid ? `${p.valid} ${plural(p.valid, ['день', 'дня', 'дней'])}` : 'без срока',
  ].join(' · ');

interface IssueSubDialogProps {
  open: boolean;
  onClose: () => void;
  member: Member | null;
  /** Планы в продаже. */
  plans: IssuePlan[];
  /** Ссылка на раздел «Абонементы» — когда планов в продаже нет. */
  plansHref: string;
  /** Начислить: страница шлёт запрос; resolve — окно закрывается, reject — остаётся (ошибку показывает страница). */
  onIssue: (planId: string) => Promise<unknown>;
}

/** Окно «Начислить абонемент» из меню игрока (26.11.2026): игрок и план — абонемент просто начисляется,
 *  без оплаты и записи в кассе. Начнёт действовать сразу, а если действующий уже есть — после него. */
export function IssueSubDialog({ open, onClose, member, plans, plansHref, onIssue }: IssueSubDialogProps) {
  const uid = useId();
  const [planId, setPlanId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const plan = plans.find(p => p.id === planId);

  // Каждое открытие — с чистого листа; единственный план выбран сразу
  useEffect(() => {
    if (!open) return;
    setPlanId(plans.length === 1 ? plans[0].id : '');
    setSubmitted(false);
    setPending(false);
  }, [open, plans]);

  const confirm = () => {
    setSubmitted(true);
    if (!plan || pending) return false;
    setPending(true);
    onIssue(plan.id).then(onClose, () => setPending(false));
    return false;
  };

  return (
    <Dialog
      open={open && Boolean(member)}
      onClose={onClose}
      size="md"
      title="Начислить абонемент"
      confirmLabel={pending ? 'Начисляем…' : 'Начислить'}
      onConfirm={confirm}
    >
      {member ? (
        <div className={styles.stack}>
          <MemberSummary member={member} />
          {plans.length ? (
            <>
              <Select
                id={`${uid}-plan`}
                label="Абонемент"
                icon="ticket"
                placeholder="Выберите абонемент"
                options={plans.map(p => ({ value: p.id, label: p.name, sub: `${brText(p.price)} · ${termText(p)}` }))}
                value={planId}
                onChange={setPlanId}
                error={submitted && !plan ? 'Выберите абонемент' : undefined}
              />
              {plan ? (
                <dl className={styles.total}>
                  <dt>Тренировок</dt>
                  <dd>{plan.sessions ?? 'без ограничений'}</dd>
                  <dt>Срок</dt>
                  <dd>{plan.valid ? `${plan.valid} ${plural(plan.valid, ['день', 'дня', 'дней'])}` : 'без срока'}</dd>
                  <dt>Начало</dt>
                  <dd>сегодня или после текущего абонемента</dd>
                </dl>
              ) : null}
            </>
          ) : (
            <Notice
              icon="ticket"
              tone="amber"
              title="Нет абонементов в продаже"
              actions={
                <Button variant="link" size="sm" href={plansHref}>
                  Открыть «Абонементы»
                </Button>
              }
            >
              Создайте план или верните его в продажу — тогда его можно будет начислить.
            </Notice>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}
