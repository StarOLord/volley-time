import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { newTgUser, openCabinet, signInCabinet } from '../helpers';

/* Вступление в группу по заявке: игрок — на публичной странице группы, организатор — в кабинете,
   вкладка «Заявки» раздела «Игроки». */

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

  // Организатор: «Игроки» → «Заявки» → «Принять в группу»
  const orgCtx = await browser.newContext();
  const organizer = await orgCtx.newPage();
  await openCabinet(organizer, OWNER_TG_ID, 'VolleyTime Минск');
  await organizer.goto('/cabinet/members');
  await organizer.getByRole('radio', { name: /Заявки/ }).click();
  const row = organizer.getByRole('row', { name: new RegExp(fullName) });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: `Действия: ${fullName}` }).click();
  await organizer.getByRole('menuitem', { name: 'Принять в группу' }).click();
  await expect(organizer.getByText(`${fullName} в группе`)).toBeVisible();

  // Игрок: после обновления — «Вы в группе»
  await player.reload();
  await expect(player.getByText('Вы в группе', { exact: true })).toBeVisible();

  await Promise.all([playerCtx.close(), orgCtx.close()]);
});
