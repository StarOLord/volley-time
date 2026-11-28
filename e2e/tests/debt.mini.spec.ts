import { expect, test } from '@playwright/test';
import { DEMO_SLUG, OWNER_TG_ID } from '../env';
import { addMember, createEvent, demoOrg, json, moveEventToPast, newTgUser, openMini } from '../helpers';

/* Неоплаченная прошлая игра закрывает запись в группе (решение продукта 15.10.2026): на главной — баннер
   «Оплатите прошлую игру», попытка записаться — окно «Сначала оплатите» с переходом к оплате. */

test('игрок с долгом сначала оплачивает прошлую игру, потом записывается', async ({ page }) => {
  const demo = await demoOrg(OWNER_TG_ID, DEMO_SLUG);
  const past = await createEvent(demo, { priceKop: 1500, title: `E2E прошлая ${Date.now() % 100_000}` });
  const next = await createEvent(demo, { priceKop: 1500 });
  const user = newTgUser('Должник');
  const { player } = await addMember(demo, DEMO_SLUG, user);
  await json(player.post(`/api/v1/events/${past.id}/bookings`, { data: { seats: 1 } }));
  await moveEventToPast(past.id);

  await openMini(page, user);
  await expect(page.getByText('Оплатите прошлую игру')).toBeVisible();

  // Попытка записаться → «Сначала оплатите прошлую игру» → «К оплате» → событие с долгом
  await page.goto(`/mini/events/${next.id}`);
  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  await page.getByRole('dialog', { name: 'Запись на тренировку' }).getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Сначала оплатите прошлую игру' });
  await expect(dialog).toContainText(past.title);
  await dialog.getByRole('button', { name: 'К оплате' }).click();
  await expect(page.getByRole('heading', { level: 1, name: past.title })).toBeVisible();

  await page.getByRole('button', { name: 'Оплатить тренировку · 15,00 Br' }).click();
  await page.getByRole('dialog', { name: 'Как оплатить тренировку?' }).getByRole('button', { name: /^Переводом/ }).click();
  await expect(page.getByText('Отметили оплату 15,00 Br · организатор подтвердит')).toBeVisible();

  // Оплата отмечена — запись открыта
  await page.goto(`/mini/events/${next.id}`);
  await page.getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  await page.getByRole('dialog', { name: 'Запись на тренировку' }).getByRole('button', { name: 'Записаться · 15,00 Br' }).click();
  await expect(page.getByRole('dialog', { name: 'Вы записаны' }).getByRole('heading', { name: 'Вы записаны!' })).toBeVisible();
});
