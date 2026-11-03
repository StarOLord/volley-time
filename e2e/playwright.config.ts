import { defineConfig, devices } from '@playwright/test';
import { WEB_URL } from './env';

/* E2E Volley Time (BACKEND_PLAN §9): вход, вступление, запись, оплата переводом, касса.
   Запуск: `npm run e2e` из корня. Стенд поднимает global-setup.ts (нужен Docker). */
export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // Сценарии делят одну базу из сидов (демо-группа, её события и касса) — по одному, без гонок
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    locale: 'ru-RU',
    timezoneId: 'Europe/Minsk',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mini\./ },
    { name: 'mini', use: { ...devices['Pixel 7'] }, testMatch: /mini\./ },
  ],
});
