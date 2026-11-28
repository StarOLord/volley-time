'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, EmptyState, Field, FileButton, TextArea, useToast } from '@volley/design-system';
import { ApiRequestError, api, errorText, unwrap } from '../../../_lib/api/client';
import { ME_KEY } from '../../../_lib/api/me';
import { PUBLIC_HOST } from '../../../_lib/site';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { timezoneLabel } from '../../organizations/organizations.data';
import { useCurrentOrgId } from '../../org.store';
import styles from './Tabs.module.css';
import { TextSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

interface ProfileForm {
  name: string;
  slug: string;
  description: string;
  city: string;
  timezone: string;
}

/** Логотип: форматы, которые принимает POST /orgs/:id/logo/upload-url, и лимит размера. */
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const;
type LogoType = (typeof LOGO_TYPES)[number];
const LOGO_MAX_BYTES = 1024 * 1024;

const EMPTY: ProfileForm = { name: '', slug: '', description: '', city: '', timezone: '' };

/** Профиль организации (GET / PATCH /orgs/:id): логотип, название, описание, город. Короткая ссылка
 *  и часовой пояс — только для чтения: их задаёт система (как при создании организации).
 *  Логотип сохраняется сразу, отдельно от формы: POST /orgs/:id/logo/upload-url → PUT файла в хранилище
 *  по presigned URL → PATCH /orgs/:id { logoKey }. */
export function ProfileTab() {
  const toast = useToast();
  const qc = useQueryClient();
  const orgId = useCurrentOrgId();
  const query = useQuery({
    queryKey: ['org', orgId],
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
  });
  const saved: ProfileForm = query.data
    ? { name: query.data.name, slug: query.data.slug, description: query.data.description, city: query.data.city, timezone: query.data.timezone }
    : EMPTY;
  const [form, setForm] = useState<ProfileForm>(saved);
  const set = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) => setForm(f => ({ ...f, [key]: value }));

  // Пришли данные с сервера — форма с ними (правки ещё не начаты)
  const loadedAt = query.dataUpdatedAt;
  useEffect(() => {
    if (query.data) setForm(saved);
  }, [loadedAt]);

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH('/api/v1/orgs/{id}', {
          params: { path: { id: orgId! } },
          body: { name: form.name.trim(), description: form.description, city: form.city.trim() },
        }),
      ),
    onSuccess: data => {
      qc.setQueryData(['org', orgId], data);
      void qc.invalidateQueries({ queryKey: ME_KEY }); // имя — в переключателе организаций
      toast('Профиль организации сохранён');
    },
    onError: e => toast(errorText(e), { tone: 'danger' }),
  });

  const logo = useMutation({
    mutationFn: async (file: File) => {
      const target = await unwrap(
        api.POST('/api/v1/orgs/{id}/logo/upload-url', {
          params: { path: { id: orgId! } },
          body: { contentType: file.type as LogoType },
        }),
      );
      let put: Response;
      try {
        put = await fetch(target.url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
      } catch {
        throw new ApiRequestError(0, 'network', 'Нет связи с хранилищем');
      }
      if (!put.ok) throw new ApiRequestError(put.status, 'upload_failed', 'Хранилище не приняло файл. Попробуйте ещё раз');
      return unwrap(api.PATCH('/api/v1/orgs/{id}', { params: { path: { id: orgId! } }, body: { logoKey: target.key } }));
    },
    onSuccess: data => {
      // Только логотип: несохранённые правки формы не трогаем
      qc.setQueryData(['org', orgId], data);
      void qc.invalidateQueries({ queryKey: ME_KEY });
      toast('Логотип обновлён');
    },
    onError: e => toast(errorText(e), { tone: 'danger' }),
  });

  const pickLogo = (file: File) => {
    if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
      toast('Логотип — PNG, JPEG, WebP или SVG', { tone: 'danger' });
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      toast('Файл больше 1 МБ — уменьшите картинку', { tone: 'danger' });
      return;
    }
    logo.mutate(file);
  };

  if (query.error) {
    return (
      <SettingsCard title="Профиль организации">
        <EmptyState size="sm" icon="close" tone="rose" title="Не удалось загрузить профиль" description={errorText(query.error)} />
      </SettingsCard>
    );
  }

  if (!query.data) {
    return (
      <SettingsCard title="Профиль организации">
        <TextSkeleton title={false} lines={5} label="Загружаем профиль" />
      </SettingsCard>
    );
  }

  const invalid = !form.name.trim() || !form.city.trim();
  return (
    <SettingsCard
      title="Профиль организации"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => setForm(saved)} disabled={save.isPending}>
            Отмена
          </Button>
          <Button variant="primary" size="sm" onClick={() => save.mutate()} disabled={!query.data || invalid || save.isPending}>
            {save.isPending ? 'Сохраняем…' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <div className={styles.logo}>
        {/* Без логотипа — монограмма цветом организации, как в переключателе и каталоге */}
        <OrgAvatar org={{ id: orgId ?? '', name: form.name || saved.name, logo: query.data?.logoUrl ?? undefined }} size="lg" />
        <div>
          <FileButton
            variant="ghost"
            size="sm"
            accept={LOGO_TYPES.join(',')}
            onFile={pickLogo}
            disabled={!query.data || logo.isPending}
          >
            {logo.isPending ? 'Загружаем…' : query.data?.logoUrl ? 'Заменить логотип' : 'Загрузить логотип'}
          </FileButton>
          <div className={styles.hint}>PNG, JPEG, WebP или SVG, до 1 МБ. Квадратный.</div>
        </div>
      </div>

      <div className={styles.formGrid}>
        <Field label="Название" value={form.name} maxLength={60} onChange={e => set('name', e.target.value)} />
        <Field
          label="Короткая ссылка"
          prefix={`${PUBLIC_HOST}/`}
          value={form.slug}
          readOnly
          tabIndex={-1}
          aria-describedby="profile-auto-hint"
        />
        <TextArea
          label="Описание"
          rows={3}
          maxLength={2000}
          value={form.description}
          onChange={e => set('description', e.target.value)}
          className={styles.full}
        />
        <Field label="Город" value={form.city} onChange={e => set('city', e.target.value)} />
        <Field
          label="Часовой пояс"
          value={form.timezone ? timezoneLabel(form.timezone) : ''}
          readOnly
          tabIndex={-1}
          aria-describedby="profile-auto-hint"
        />
        <p id="profile-auto-hint" className={`${styles.hint} ${styles.full}`}>
          Короткая ссылка и часовой пояс задаются автоматически: ссылка — из названия при создании, пояс — по устройству.
        </p>
      </div>
    </SettingsCard>
  );
}
