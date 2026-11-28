import { devices, expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, json, newTgUser, openCabinet, openMini } from '../helpers';

/* Оплата переводом: игрок отмечает «Я перевёл на карту» в Mini App → организатор подтверждает
   в кабинете («Дела на сегодня» на обзоре → «Получено») → приход в кассе. */

test('игрок отмечает перевод, организатор подтверждает, деньги в кассе', async ({ browser }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const event = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Плательщик');
  const name = `${user.first_name} ${user.last_name}`;
  const { player } = await addMember(demo, DEMO_SLUG, user);
  await json(player.post(`/api/v1/events/${event.id}/bookings`, { data: { seats: 1 } }));

  // Игрок: событие → «Оплатить тренировку» → «Переводом»
  const miniCtx = await browser.newContext({ ...devices['Pixel 7'] });
  const mini = await miniCtx.newPage();
  await openMini(mini, user, `/mini/events/${event.id}`);
  await mini.getByRole('button', { name: 'Оплатить тренировку · 15,00 Br' }).click();
  await mini.getByRole('dialog', { name: 'Как оплатить тренировку?' }).getByRole('button', { name: /^Переводом/ }).click();
  await expect(mini.getByText('Отметили оплату 15,00 Br · организатор подтвердит')).toBeVisible();
  await expect(mini.getByText('Оплата 15,00 Br отмечена — ждёт подтверждения организатора.')).toBeVisible();

  // Организатор: обзор → «Дела на сегодня» → «Получено» (кнопка; тумблера больше нет, 27.11.2026)
  const cabCtx = await browser.newContext();
  const cab = await cabCtx.newPage();
  await openCabinet(cab, OWNER_TG_ID, 'VolleyTime Минск');
  await cab.getByRole('button', { name: `Деньги получены: ${name}, 15,00 Br` }).click();
  await cab.getByRole('alertdialog').getByRole('button', { name: 'Да, деньги получены' }).click();
  await expect(cab.getByText('Оплата получена · +15,00 Br в кассу')).toBeVisible();

  // Касса: приход переводом от игрока за эту игру
  await cab.goto('/cabinet/ledger');
  // Таблица листается страницами (28.11.2026) — строку ищем поиском над таблицей
  await cab.getByRole('searchbox', { name: 'Поиск: Журнал кассы' }).fill(name);
  const row = cab.getByRole('table', { name: 'Журнал кассы' }).getByRole('row', { name: new RegExp(`${name} · ${event.title}`) });
  await expect(row).toContainText('+15,00 Br');
  await expect(row).toContainText('перевод');

  // Игрок видит, что оплачено
  await mini.reload();
  await expect(mini.getByText('Оплачено · 15,00 Br.')).toBeVisible();

  await Promise.all([miniCtx.close(), cabCtx.close()]);
});
