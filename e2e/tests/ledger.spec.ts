import { expect, test } from '@playwright/test';
import { OWNER_TG_ID } from '../env';
import { openCabinet } from '../helpers';

/* Касса: ручная запись расхода и сторно. */

test('организатор добавляет расход и сторнирует его', async ({ page }) => {
  const comment = `E2E мячи ${Date.now() % 100_000}`;
  await openCabinet(page, OWNER_TG_ID, 'VolleyTime Минск');
  await page.goto('/cabinet/ledger');
  await page.getByRole('link', { name: 'Добавить запись' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Новый расход' })).toBeVisible();
  await page.getByLabel('Сумма, BYN').fill('37,50');
  await page.getByRole('radiogroup', { name: 'Категория' }).getByRole('radio', { name: 'Мячи / инвентарь' }).click();
  await page.getByLabel('Комментарий').fill(comment);
  await page.getByRole('button', { name: 'Сохранить' }).click();

  await expect(page.getByText('Расход добавлен · −37,50 Br')).toBeVisible();
  await expect(page).toHaveURL(/\/cabinet\/ledger$/);
  // Таблица листается страницами (28.11.2026) — строку ищем поиском над таблицей
  await page.getByRole('searchbox', { name: 'Поиск: Журнал кассы' }).fill(comment);
  const row = page.getByRole('table', { name: 'Журнал кассы' }).getByRole('row', { name: new RegExp(comment) });
  await expect(row).toContainText('мячи / инвентарь');
  await expect(row).toContainText('−37,50 Br');

  await row.getByRole('button', { name: `Действия: ${comment}` }).click();
  await page.getByRole('menuitem', { name: 'Сторнировать' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Сторно' }).click();
  await expect(row).toContainText('сторнирована');
});
