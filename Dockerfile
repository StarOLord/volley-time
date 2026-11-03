# Лендинг Volley Time: Next.js-приложение web/ + workspace-пакет @volley/design-system.
# Mini App — раздел /mini того же приложения. (Ранний прототип Mini App из app/ — Dockerfile.prototype, архив.)

# --- build ---
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY design-system/package.json design-system/
COPY packages/api-client/package.json packages/api-client/
COPY web/package.json web/
# Storybook/Vite не нужны для сборки страницы — ставим только web и его зависимости
# (workspace-пакеты @volley/design-system и @volley/api-client — исходниками, Next их транспилирует).
RUN npm ci --workspace web --include-workspace-root=false
COPY design-system/ design-system/
COPY packages/api-client/ packages/api-client/
COPY web/ web/
# NEXT_PUBLIC_* Next вшивает в бандл при сборке: бот (Telegram Login Widget) задаётся build-arg-ами,
# поэтому у prod и staging разные образы web (deploy.yml: теги prod-* / staging-*). Локально — пусто, как и раньше.
# API_URL тоже фиксируется при сборке: rewrites() из next.config попадают в манифест маршрутов, а не читают
# окружение на старте. http://api:4000 — имя сервиса api в compose (локальном и deploy/).
ARG NEXT_PUBLIC_TG_BOT_ID=
ARG NEXT_PUBLIC_TG_BOT_USERNAME=volleytime_bot
# Бот поддержки (web/app/_lib/support.ts): пусто — поддержка в основном боте
ARG NEXT_PUBLIC_SUPPORT_BOT_USERNAME=
# Адрес окружения для ссылок на страницы групп (web/app/_lib/site.ts → PUBLIC_URL): пусто — боевой
ARG NEXT_PUBLIC_SITE_URL=
ARG API_URL=http://api:4000
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_TG_BOT_ID=$NEXT_PUBLIC_TG_BOT_ID NEXT_PUBLIC_TG_BOT_USERNAME=$NEXT_PUBLIC_TG_BOT_USERNAME NEXT_PUBLIC_SUPPORT_BOT_USERNAME=$NEXT_PUBLIC_SUPPORT_BOT_USERNAME NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL API_URL=$API_URL
RUN npm --prefix web run build

# --- runtime ---
FROM node:22-alpine
WORKDIR /repo
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /repo /repo
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "web", "-p", "3000"]
