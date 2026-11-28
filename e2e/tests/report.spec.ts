import { expect, test } from '@playwright/test';
import { API_URL, OWNER_TG_ID } from '../env';
import { apiAs, json, newTgUser, openCabinet, signInCabinet } from '../helpers';

/* Модерация каталога: игрок жалуется на группу со страницы группы, админ платформы скрывает её из каталога. */

const SLUG = 'minskvoley';
const NAME = 'МинскВолей · Воскресные';

test('жалоба на группу → админ скрывает её из каталога', async ({ browser, request }) => {
  const user = newTgUser('Бдительный');
  const playerCtx = await browser.newContext();
  await signInCabinet(playerCtx, user);
  const player = await playerCtx.newPage();
  await player.goto(`/${SLUG}`);
  await player.getByRole('button', { name: 'Пожаловаться' }).click();
  const dialog = player.getByRole('alertdialog', { name: `Жалоба на «${NAME}»` });
  await dialog.getByRole('radio', { name: /Мошенничество/ }).click();
  await dialog.getByLabel('Комментарий').fill('E2E: просят предоплату и не приходят');
  await dialog.getByRole('button', { name: 'Отправить' }).click();
  await expect(player.getByText('Жалоба отправлена · спасибо, проверим')).toBeVisible();

  // Админ (владелец демо-групп — админ платформы в сидах): «Жалобы» → «Скрыть»
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await openCabinet(admin, OWNER_TG_ID, 'VolleyTime Минск');
  await admin.goto('/admin/reports');
  // Таблица листается страницами (28.11.2026) — строку ищем поиском над таблицей
  await admin.getByRole('searchbox', { name: 'Поиск: Жалобы на группы' }).fill('E2E: просят предоплату');
  const row = admin.getByRole('row', { name: /E2E: просят предоплату/ });
  await expect(row).toContainText(NAME);
  await row.getByRole('button', { name: 'Скрыть' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Скрыть' }).click();
  await expect(admin.getByText(`«${NAME}» скрыта из каталога`)).toBeVisible();

  const catalog = await json<{ items: { slug: string }[] }>(request.get(`${API_URL}/api/v1/clubs?limit=50`));
  expect(catalog.items.map(c => c.slug)).not.toContain(SLUG);

  // Вернуть группу в каталог — чтобы прогон не менял сиды для других сценариев
  const ownerApi = await apiAs({ id: OWNER_TG_ID, first_name: 'Иван' });
  const org = (await json<{ items: { id: string; slug: string }[] }>(ownerApi.get(`/api/v1/admin/orgs?q=${SLUG}`))).items.find(o => o.slug === SLUG)!;
  await json(ownerApi.post(`/api/v1/admin/orgs/${org.id}/catalog`, { data: { hidden: false } }));
  await Promise.all([playerCtx.close(), adminCtx.close()]);
});
