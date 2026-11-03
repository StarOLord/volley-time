'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Chip, EmptyState, useToast } from '@volley/design-system';
import { api, errorText, unwrap } from '../../_lib/api/client';
import { ME_KEY } from '../../_lib/api/me';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { startInvite } from '../_lib/telegram';
import { setGroup } from '../mini.store';
import { MINI_ROUTES } from '../routes';
import styles from './Join.module.css';

/** Вступление по ссылке-приглашению (t.me/<bot>/app?startapp=org_<code>): POST /invites/:code/accept.
 *  Группа с заявками — заявка уходит организатору; открытая — игрок сразу в группе. */
export default function JoinPage() {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => setCode(startInvite()), []);

  const join = useMutation({
    mutationFn: (c: string) => unwrap(api.POST('/api/v1/invites/{code}/accept', { params: { path: { code: c } } })),
    onSuccess: r => {
      void qc.invalidateQueries({ queryKey: ME_KEY });
      if (r.status === 'active') {
        setGroup(r.orgId);
        toast(r.already ? `Вы уже в «${r.name}»` : `Добро пожаловать в «${r.name}»!`);
        router.push(MINI_ROUTES.home);
      } else toast(`Заявка в «${r.name}» отправлена — организатор рассмотрит её`);
    },
    onError: e => toast(errorText(e), { tone: 'danger' }),
  });

  return (
    <MiniPage
      title="Приглашение"
      back={MINI_ROUTES.home}
      footer={
        code ? (
          <Button size="lg" fullWidth onClick={() => join.mutate(code)} disabled={join.isPending || join.data?.status === 'requested'}>
            {join.data?.status === 'requested' ? 'Заявка отправлена' : 'Вступить в группу'}
          </Button>
        ) : undefined
      }
    >
      <div className={styles.badge}>
        <Chip tone="neutral" pill>
          Приглашение в Telegram
        </Chip>
      </div>
      {code ? (
        <Card variant="paper" className={styles.card}>
          <h2 className={styles.name}>{join.data?.name ?? 'Вас пригласили в группу'}</h2>
          <p className={styles.sub}>
            {join.data?.status === 'requested' ? 'Организатор получит заявку и примет её в боте или в кабинете.' : 'Нажмите «Вступить» — группа появится на главной.'}
          </p>
        </Card>
      ) : (
        <Card variant="paper" className={styles.card}>
          <EmptyState
            icon="link"
            title="Нет ссылки-приглашения"
            description="Попросите у организатора ссылку на группу — откройте её в Telegram, и приглашение появится здесь. Открытые группы — в каталоге."
            actions={
              <Button size="sm" variant="ghost" href="/clubs">
                Каталог групп
              </Button>
            }
          />
        </Card>
      )}
      <p className={styles.note}>Вступив, вы сможете записываться на тренировки и платить абонементом или наличными организатору.</p>
    </MiniPage>
  );
}
