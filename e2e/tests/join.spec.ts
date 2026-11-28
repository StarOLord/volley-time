import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { newTgUser, openCabinet, signInCabinet } from '../helpers';

/* Вступление в группу по заявке: игрок — на публичной странице группы, организатор — в кабинете,
   блок «Заявки на вступление» раздела «Игроки» (над таблицей, 26.11.2026). */

test('игрок подаёт заявку, организатор принимает, игрок в группе', async ({ browser }) => {
  const user = newTgUser('Заявитель');
  const fullName = `${user.first_name} ${user.last_name}`;

  // Игрок: страница группы → «Подать заявку» → подтверждение
  const playerCtx = await browser.newContext();
  await signInCabinet(playerCtx, user);
  const player = await playerCtx.newPage();
  await player.goto(`/${DEMO_SLUG}`);
  await player.getByRole('button', { name: 'Подать заявку' }).click();
  await player.getByRole('alertdialog').getByRole('button', { name: 'Отправить заявку' }).click();
  await expect(player.getByText('Заявка на рассмотрении')).toBeVisible();

  // Организатор: «Игроки» → блок «Заявки на вступление» над таблицей → зелёная «Принять»
  const orgCtx = await browser.newContext();
  const organizer = await orgCtx.newPage();
  await openCabinet(organizer, OWNER_TG_ID, 'VolleyTime Минск');
  await organizer.goto('/cabinet/members');
  const requests = organizer.getByRole('region', { name: /Заявки на вступление/ });
  await requests.getByRole('button', { name: `Принять: ${fullName}` }).click();
  await expect(organizer.getByText(`${fullName} в группе`)).toBeVisible();

  // Игрок: после обновления — «Вы в группе»
  await player.reload();
  await expect(player.getByText('Вы в группе', { exact: true })).toBeVisible();

  await Promise.all([playerCtx.close(), orgCtx.close()]);
});
