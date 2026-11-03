/** @type {import('next').NextConfig} */
const nextConfig = {
  // Отдельная папка сборки для E2E (e2e/global-setup.ts): второй next dev не мешает основному на :3010.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Компоненты дизайн-системы и клиент API поставляются как исходники (TS + CSS Modules) —
  // Next транспилирует их из workspace-пакетов.
  transpilePackages: ['@volley/design-system', '@volley/api-client'],
  // API на том же origin, что и сайт: cookie-сессия кабинета ставится на домен сайта,
  // её видит middleware (/cabinet/*). API_URL — адрес бэкенда для сервера Next.
  async rewrites() {
    const api = process.env.API_URL ?? 'http://localhost:4000';
    return [{ source: '/api/v1/:path*', destination: `${api}/api/v1/:path*` }];
  },
};

export default nextConfig;
