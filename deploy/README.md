# Деплой Volley Time: prod и staging на одном VPS

Один сервер (Contabo, Ubuntu 24.04, 6 vCPU / 12 ГБ / 100 ГБ NVMe), Docker Compose, два изолированных
стека `volley-prod` и `volley-staging` (у каждого свои Postgres, Redis, S3 и бот), общий reverse-proxy
Caddy с TLS. Образы собирает GitHub Actions и кладёт в GHCR, на сервер деплой идёт по SSH. Дампы базы
ночью уходят в Cloudflare R2. DNS и прокси — Cloudflare.

Домен — `volleytime.app`; другой домен — заменить везде в `.env`-файлах и `deploy/caddy/.env`
(Caddyfile и compose домен не зашивают). Зона `.app` целиком входит в HSTS-preload браузеров: сайт
открывается только по HTTPS, редиректы с HTTP браузеры даже не запрашивают — поэтому всё, что ставит
ссылки (`APP_URL`, `/setdomain`, вебхуки), должно быть `https://`.

## Что где

| Хост | Куда | Зачем |
|---|---|---|
| `volleytime.app`, `www.` → редирект | `volley-prod-web:3000` | Сайт, кабинет, Mini App (`/mini`) |
| `api.volleytime.app` | `volley-prod-api:4000` (только `/health`, `/api/v1/payments/webhooks/*`) и `volley-prod-bot:4001` (`/telegram/*`) | Вебхуки bePaid и Telegram; остальное API снаружи не видно — сайт ходит в api через прокси Next |
| `files.volleytime.app` | `volley-prod-s3:9000` (+ CORS с сайта) | Presigned PUT логотипов из браузера, публичные файлы |
| `staging.`, `api-staging.`, `files-staging.` | то же для `volley-staging-*` | Staging |
| `gavrilovdesign.ru`, `www.` → редирект | `portfolio-web:80` (сеть `portfolio`) | Портфолио — не Volley Time: отдельный docker-проект `/opt/portfolio` со своим деплоем, без Cloudflare, сертификат по HTTP-01 |

Файлы:

| Файл | Что |
|---|---|
| `deploy/compose.yml` | Стек приложения: postgres, redis, s3 (SeaweedFS), migrate, api, worker, bot, web, backup. Один файл на оба окружения — значения из `deploy/.env.<env>` |
| `deploy/.env.prod.example`, `.env.staging.example` | Все переменные с комментариями. На сервере — `deploy/.env.prod`, `deploy/.env.staging` (в git не попадают) |
| `deploy/caddy/` | `compose.yml`, `Dockerfile` (Caddy + модули `cloudflare` для DNS-01 и `caddy-cloudflare-ip` для настоящих IP клиентов), `conf/Caddyfile` (в контейнер подключается каталог `conf/`, не файл — иначе `caddy reload` после rsync видит старую версию), `.env.example` |
| `deploy/backup/Dockerfile` | `postgres:16-alpine` + rclone + `backend/infra/backup.sh`, `restore-check.sh` |
| `deploy/scripts/compose.sh <env> …` | `docker compose` для одного стека (проект, env-файл, compose-файл уже подставлены) |
| `deploy/scripts/deploy.sh <env> <backend_tag> <web_tag>` | Обновление стека: теги в `.env`, pull, миграции, перезапуск, healthcheck. Зовёт GitHub Actions; руками — для отката |
| `.github/workflows/deploy.yml` | Сборка и публикация образов, деплой staging после CI на `main`, prod — вручную или по тегу `v*` |

Порты наружу не публикуются, кроме 80/443 у Caddy. У каждого стека своя сеть (`volley-prod`,
`volley-staging`), Caddy подключён к обеим и ходит к контейнерам по именам; внутри стека сервисы видят
друг друга по именам сервисов (`api`, `postgres`, `s3`). Все контейнеры — с лимитом памяти и ротацией
логов (json-file, 3 × 10 МБ). Память: prod ≈ 4 ГБ, staging ≈ 2,5 ГБ, лимиты — в `.env` (`MEM_*`).

Образы в GHCR (`ghcr.io/<owner>/…`, owner в нижнем регистре):
`volley-backend:<sha12>` / `:latest`, `volley-backup:<sha12>` / `:latest`,
`volley-web:prod-<sha12>` / `:prod-latest`, `volley-web:staging-<sha12>` / `:staging-latest`.
Web — два образа, потому что Next вшивает `NEXT_PUBLIC_TG_BOT_ID` / `USERNAME` (Telegram Login Widget)
при сборке, а боты у prod и staging разные. Адрес API для прокси `/api/v1` тоже фиксируется при сборке
(`API_URL=http://api:4000`, `rewrites()` в `next.config.mjs`) — одинаковый для обоих стеков.

## 1. Сервер

Под root на свежей Ubuntu 24.04:

```bash
apt update && apt -y upgrade
# Docker из официального репозитория
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" > /etc/apt/sources.list.d/docker.list
apt update && apt -y install docker-ce docker-ce-cli containerd.io docker-compose-plugin rsync ufw
# Пользователь деплоя (под ним ходит GitHub Actions)
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
# сюда — публичный ключ, пара для деплоя: ssh-keygen -t ed25519 -C volley-deploy -f volley-deploy (на своей машине)
nano /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys && chown -R deploy:deploy /home/deploy/.ssh
# Каталог проекта
mkdir -p /opt/volley && chown deploy:deploy /opt/volley
# Файрвол: ssh, http, https
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw --force enable
# Автообновления безопасности
apt -y install unattended-upgrades && dpkg-reconfigure -f noninteractive unattended-upgrades
```

Docker пишет логи контейнеров в json-file с ротацией из compose; swap на 12 ГБ не нужен. Docker по
умолчанию ходит мимо ufw для опубликованных портов — у нас опубликованы только 80/443 Caddy, так и задумано.

Дальше всё — под `deploy`:

```bash
ssh deploy@<ip>
mkdir -p /opt/volley/deploy /opt/volley/backups
```

`deploy/` из репозитория на сервер кладёт workflow (rsync при каждом деплое). Для первого запуска
скопировать руками со своей машины:

```bash
rsync -az --exclude '.env' --exclude '.env.prod' --exclude '.env.staging' deploy/ deploy@<ip>:/opt/volley/deploy/
```

## 2. Cloudflare

DNS (зона `volleytime.app`), все записи **Proxied** (оранжевое облако), `A` на IP сервера:
`@`, `www`, `api`, `files`, `staging`, `api-staging`, `files-staging`. Имена нарочно первого уровня —
Universal SSL Cloudflare покрывает только `*.volleytime.app`.

SSL/TLS → Overview: **Full (strict)**. Edge Certificates: Always Use HTTPS и HSTS — вкл. (зона `.app` и так
в preload). Сертификат на origin выдаёт Let's Encrypt через **DNS-01** (Caddy сам создаёт TXT-записи
через API Cloudflare), поэтому «strict» проходит, а HTTP-challenge не нужен: за прокси и в HSTS-зоне
он ненадёжен (Cloudflare может перехватить или перенаправить `/.well-known/acme-challenge/`).

Запасной вариант, если DNS-01 почему-то не выпускается (нет прав у токена, лимиты Let's Encrypt):
Cloudflare → SSL/TLS → Origin Server → Create Certificate (RSA, hosts `volleytime.app`, `*.volleytime.app`,
15 лет). Сохранить на сервере `deploy/caddy/certs/origin.pem` и `origin.key` (chmod 600), в
`deploy/caddy/compose.yml` добавить volume `./certs:/certs:ro`, а в `conf/Caddyfile` вместо блока `tls { dns … }`
написать `tls /certs/origin.pem /certs/origin.key`. Такой сертификат доверяет только Cloudflare, то есть
работает лишь при включённом прокси (оранжевое облако) — для «Full (strict)» этого достаточно.

API-токен для DNS-01: My Profile → API Tokens → Create Token → Edit zone DNS: права
`Zone → DNS → Edit`, `Zone → Zone → Read`, Zone Resources — только эта зона. Токен — в `deploy/caddy/.env`.

R2 для бэкапов: R2 → Create bucket `volley-backups` (регион — любой, Automatic). R2 → Manage R2 API
Tokens → Create: Object Read & Write, только этот бакет. Запомнить Access Key ID, Secret Access Key
и endpoint `https://<account-id>.r2.cloudflarestorage.com` — в `deploy/.env.prod`.

Загрузка логотипов идёт через `files.volleytime.app` за прокси Cloudflare: лимит тела запроса на
бесплатном плане 100 МБ, логотипов хватает.

### Админка за Cloudflare Access

Админка — часть того же сайта (`/admin`, API `/api/v1/admin/*`), права — флаг `users.is_admin`. Чтобы угнанный
Telegram-аккаунт или cookie сессии не открывали админку, перед ней стоит второй фактор — Cloudflare Access
(Zero Trust, бесплатно до 50 пользователей):

1. Zero Trust → Settings → Authentication: метод входа **One-time PIN** (код на почту) или Google / GitHub.
2. Access → Applications → Add → **Self-hosted**, имя «Volley Time admin», Session Duration — 24 h.
   Public hostnames — четыре пути (Access закрывает путь и всё под ним):
   `volleytime.app/admin`, `volleytime.app/api/v1/admin`, `staging.volleytime.app/admin`,
   `staging.volleytime.app/api/v1/admin`. Можно завести отдельное приложение на staging.
3. Policy: Action **Allow**, Include → Emails — почты админов платформы.
4. В приложении → Overview: скопировать **Application Audience (AUD) Tag**; домен команды — Settings →
   Custom Pages → Team domain (`<team>.cloudflareaccess.com`). Записать в `deploy/.env.<env>`:
   `CF_ACCESS_TEAM_DOMAIN=<team>.cloudflareaccess.com`, `CF_ACCESS_AUD=<tag>` (несколько — через запятую),
   и перезапустить api: `deploy/scripts/compose.sh prod up -d api`.

Что проверяет бэкенд (`backend/src/modules/auth/access.service.ts`): JWT из заголовка
`Cf-Access-Jwt-Assertion` или cookie `CF_Authorization` — подпись по ключам команды
(`https://<team>/cdn-cgi/access/certs`), `iss`, `aud`, срок. Без валидного JWT `/api/v1/admin/*` отвечает
`403 admin_access_required` — даже если запрос пришёл на IP сервера в обход Cloudflare. Админ без Access в
чужой организации — как посторонний; с Access — права владельца и запись `admin.org_access` в журнал
(просмотр — не чаще раза в час, изменения — каждый раз).

Проверка после настройки: в приватном окне `https://volleytime.app/admin` → экран входа Cloudflare;
после кода — админка. `curl -s https://volleytime.app/api/v1/admin/orgs` → редирект на Access, не JSON.

## 3. Боты в @BotFather

Два бота: боевой (`volleytime_bot`) и тестовый (`volleytime_staging_bot`), у каждого:

1. `/newbot` → токен → `TELEGRAM_BOT_TOKEN` своего окружения. Числовой id бота — часть токена до `:` —
   в переменные GitHub `TG_BOT_ID_PROD` / `TG_BOT_ID_STAGING` (вшивается в образ web).
2. `/setdomain` → `volleytime.app` (для staging — `staging.volleytime.app`): без этого Telegram Login
   Widget на сайте не работает.
3. `/newapp` не нужен: бот сам ставит кнопку меню «Открыть» на `APP_URL/mini` при старте
   (`setChatMenuButton`), а Mini App открывается по ссылке и из кнопки.
4. Webhook тоже ставит бот при старте (`setWebhook` на `TELEGRAM_WEBHOOK_URL` с секретом
   `TELEGRAM_WEBHOOK_SECRET`) — руками ничего делать не нужно.

### Поддержка

Пользователь пишет отдельному боту поддержки `@volleytime_help_bot` (`backend/src/modules/support`), обращение
появляется в `/admin/support`, ответ админа бот поддержки присылает пользователю. Уведомление о новом обращении
приходит всем админам платформы (`users.is_admin`) от основного бота. Группа поддержки и `SUPPORT_CHAT_ID` больше
не используются (21.10.2026, переменную можно удалить из `deploy/.env.<env>`).

1. Токен бота поддержки от @BotFather → `SUPPORT_BOT_TOKEN` в `deploy/.env.<env>` (+ `SUPPORT_BOT_USERNAME`).
   Webhook (`/telegram/support-webhook` хоста `TELEGRAM_WEBHOOK_URL`, тот же секрет) и команду `/start` бот ставит
   сам при старте; Caddy уже проксирует `/telegram/*` в контейнер бота.
2. Ссылки «Поддержка» на сайте вшиваются при сборке web: prod — `volleytime_help_bot` (GitHub Variable
   `SUPPORT_BOT_USERNAME_PROD` переопределяет), staging — `SUPPORT_BOT_USERNAME_STAGING` (пусто — основной бот).
   **Токен на сервере — до деплоя web**, иначе ссылки поведут в бот, который никто не слушает.
3. Без `SUPPORT_BOT_TOKEN` поддержка принимается основным ботом, как раньше (`?start=support_<source>`).
4. Профиль бота (описание, аватар) — `deploy/telegram-bot/README.md` → «Бот поддержки».

## 4. Секреты и `.env`

```bash
cd /opt/volley/deploy
cp .env.prod.example .env.prod && cp .env.staging.example .env.staging && cp caddy/.env.example caddy/.env
chmod 600 .env.prod .env.staging caddy/.env
```

Сгенерировать значения (для каждого окружения — свои):

```bash
openssl rand -base64 32    # APP_SECRET, MERCHANT_ENC_KEY (ровно 32 байта base64), METRICS_TOKEN
openssl rand -hex 32       # POSTGRES_PASSWORD, S3_ACCESS_KEY, S3_SECRET_KEY (попадают в URL) и TELEGRAM_WEBHOOK_SECRET
                           # (Telegram принимает только A-Z, a-z, 0-9, «_», «-»; base64 даёт «secret token contains illegal characters»)
```

Заполнить всё, что пусто в примерах (комментарии — там же). Обязательное: `IMAGE_PREFIX`
(`ghcr.io/<owner в нижнем регистре>`), домены, `POSTGRES_PASSWORD`, `S3_*`, `TELEGRAM_*`, `APP_SECRET`,
`MERCHANT_ENC_KEY`, `METRICS_TOKEN`; для prod — `R2_*`. Пустое обязательное значение валит
`docker compose config`, так что проверка простая:

```bash
deploy/scripts/compose.sh prod config -q && deploy/scripts/compose.sh staging config -q && echo ok
```

На prod: `SEED=0` всегда, `BILLING_ENABLED=false` (бесплатный запуск), `PAYMENTS_PROVIDER=bepaid`.
`INDEXNOW_KEY` (быстрая индексация групп в Яндексе) — только на prod: `openssl rand -hex 16`, один ключ
для api и web; после деплоя `https://volleytime.app/indexnow-key.txt` отдаёт его. На staging не задавать —
пустой ключ выключает пинг. Подробно — `pages/seo.md` → «Быстрая индексация».
На staging при первом запуске можно `SEED=1` и свой Telegram id в `SEED_OWNER_TG_ID` — демо-данные,
после запуска вернуть `SEED=0`.

## 5. GitHub

Settings → Secrets and variables → Actions:

- **Secrets:** `DEPLOY_HOST` (IP или хост сервера), `DEPLOY_USER` (`deploy`), `DEPLOY_SSH_KEY`
  (приватный ключ `volley-deploy` целиком); `ANTHROPIC_API_KEY` — для «Что нового» (необязателен, см. ниже).
- **Variables:** `TG_BOT_ID_PROD`, `TG_BOT_USERNAME_PROD`, `TG_BOT_ID_STAGING`, `TG_BOT_USERNAME_STAGING`;
  `DEPLOY_PATH` — если не `/opt/volley`.
- Settings → Environments: создать `staging` и `prod`; на `prod` можно включить Required reviewers —
  тогда деплой на прод ждёт подтверждения в Actions.
- Образы публикуются `GITHUB_TOKEN`, он же логинит сервер в GHCR на время деплоя. Для `pull` руками
  нужен свой PAT (classic, `read:packages`): `echo <PAT> | docker login ghcr.io -u <login> --password-stdin`,
  либо сделать пакеты публичными (Packages → пакет → Package settings → Change visibility).

**«Что нового»** (кнопка в шапке кабинета). После деплоя в prod шаг «Что нового» в `deploy.yml` берёт у сервера
sha прошлой выкатки (`compose.sh prod exec -T api node dist/changelog.cli.js last-sha`), собирает коммиты от неё
до выкатываемого, и `scripts/changelog/generate.mjs` просит Claude (`claude-opus-5-5`) пересказать их для
организатора: новое / улучшили / исправили, без технических деталей. Результат уходит в БД
(`… changelog.cli.js publish` с JSON на stdin) и сразу виден в кабинете. Без секрета `ANTHROPIC_API_KEY`, при
откате, повторном деплое того же коммита или только внутренних правках шаг ничего не публикует; его сбой
деплой не ломает. Коммит, который не должен попасть в список, — с `[skip changelog]` в сообщении.
Проверить руками (локально, нужен ключ): `node scripts/changelog/generate.mjs --from <sha> --to HEAD --out /tmp/n.json`.
**Пока шаг выключен** (26.11.2026): работает только при переменной Actions `CHANGELOG_AUTO=true` (и секрете
`ANTHROPIC_API_KEY`). Без неё список выкатки публикуется руками — JSON `{ sha, version, prevSha, notes }`
(`notes` — `[{ kind: new|improved|fixed, title, text?, points? }]`) на stdin:
`ssh deploy@<сервер> '/opt/volley/deploy/scripts/compose.sh prod exec -T api node dist/changelog.cli.js publish' < notes.json`.
`version` — номер для людей («0.2.0»), в панели — рядом с датой; деплой тегом `v0.2.0` подставляет его сам.

Первая сборка образов: Actions → Deploy → Run workflow (`environment: staging`) — соберёт образы и
попробует задеплоить staging; до того как стек на сервере запущен, деплой упадёт на `up` — это нормально,
образы уже в GHCR. Либо просто влить что-то в `main`: после зелёного CI запустится Deploy.

## 6. Первый запуск

Под `deploy` на сервере, после того как образы есть в GHCR и сервер залогинен в GHCR (п. 5):

```bash
cd /opt/volley

# Staging
deploy/scripts/compose.sh staging pull
deploy/scripts/compose.sh staging up -d --wait        # migrate → api, worker, bot, web, backup
deploy/scripts/compose.sh staging logs migrate        # «migrations applied»
deploy/scripts/compose.sh staging exec api wget -qO- http://127.0.0.1:4000/health   # {"status":"ok","db":"ok","redis":"ok"}
deploy/scripts/compose.sh staging exec bot wget -qO- http://127.0.0.1:4001/health

# Prod — так же
deploy/scripts/compose.sh prod pull
deploy/scripts/compose.sh prod up -d --wait
deploy/scripts/compose.sh prod logs migrate
deploy/scripts/compose.sh prod exec api wget -qO- http://127.0.0.1:4000/health

# Caddy — после обоих стеков (подключается к их сетям); сборка образа с модулями ~2–3 минуты, один раз
docker compose -f deploy/caddy/compose.yml up -d --build
docker compose -f deploy/caddy/compose.yml logs -f caddy   # ждать «certificate obtained successfully» для *.volleytime.app
```

Проверка снаружи:

```bash
curl -sI https://volleytime.app | head -3                     # 200, server: cloudflare
curl -s https://api.volleytime.app/health                     # {"status":"ok",…}
curl -s -o /dev/null -w '%{http_code}\n' https://api.volleytime.app/api/v1/me   # 404 — API снаружи закрыт
curl -s https://staging.volleytime.app -o /dev/null -w '%{http_code}\n'
```

Бот: `https://api.telegram.org/bot<TOKEN>/getWebhookInfo` должен показывать `url: https://api.volleytime.app/telegram/webhook`
и `pending_update_count: 0`; `/start` боту отвечает. Если бот стартовал раньше, чем поднялся Caddy и
DNS, он всё равно уже вызвал `setWebhook` — Telegram будет доставлять, как только адрес заработает
(`last_error_message` в `getWebhookInfo` исчезнет).

Вход на сайте: `/login` → кнопка Telegram → окно подтверждения (нужен `/setdomain`, п. 3) → кабинет.
Логотип организации в настройках — загрузка идёт на `files.volleytime.app` (presigned PUT, CORS от Caddy).

Бэкап и восстановление, сразу после первого запуска:

```bash
deploy/scripts/compose.sh prod run --rm backup /infra/backup.sh once      # дамп в /opt/volley/backups/prod + копия в R2
ls -la backups/prod
deploy/scripts/compose.sh prod run --rm backup rclone ls r2:volley-backups/prod
deploy/scripts/compose.sh prod run --rm backup /infra/restore-check.sh    # последний дамп → временная БД → «restore-check: OK»
```

Дальше бэкап идёт сам в `BACKUP_AT` (UTC): локально хранится `BACKUP_KEEP_DAYS`, в R2 —
`BACKUP_REMOTE_KEEP_DAYS`. Раз в месяц полезно повторять `restore-check.sh`.

## 7. Как деплоится дальше

- **Staging** — само: пуш в `main` → CI зелёный → Deploy собирает образы (`<sha12>`) и по SSH зовёт
  `deploy/scripts/deploy.sh staging <sha> staging-<sha>`.
- **Prod** — Actions → Deploy → Run workflow → `environment: prod` (поле `ref` — коммит или тег, пусто —
  `main`), либо тег: `git tag v1.0.0 && git push origin v1.0.0`.
- `deploy.sh` пишет теги в `.env.<env>`, `pull`, `up -d --wait` (migrate отрабатывает до старта api,
  пересоздаются только контейнеры с новым образом), проверяет `/health` api и bot, перечитывает
  Caddyfile, чистит старые образы.
- **Откат:** `deploy/scripts/deploy.sh prod <старый sha> prod-<старый sha>` на сервере (sha — из
  истории Actions или `docker images`). Миграции назад не откатываются — откатывать только совместимые с
  базой версии.
- Изменения в `deploy/` (compose, Caddyfile) приезжают тем же деплоем; `.env`-файлы на сервере rsync не
  трогает. Поменяли только Caddyfile — `docker compose -f deploy/caddy/compose.yml exec caddy caddy reload --config /etc/caddy/Caddyfile`.

## 8. Эксплуатация

```bash
deploy/scripts/compose.sh prod ps
deploy/scripts/compose.sh prod logs -f --tail 200 api worker bot
deploy/scripts/compose.sh prod exec postgres psql -U volley volley
docker stats --no-stream                  # память по контейнерам
df -h / && docker system df               # диск
```

Восстановить базу из дампа (стек останавливается на время восстановления):

```bash
cd /opt/volley
deploy/scripts/compose.sh prod run --rm backup rclone copy r2:volley-backups/prod /backups --include 'volley-2026*.dump'   # если нужен дамп из R2
deploy/scripts/compose.sh prod stop api worker bot
deploy/scripts/compose.sh prod run --rm backup sh -c 'pg_restore --clean --if-exists --no-owner -d volley /backups/volley-<дата>.dump'
deploy/scripts/compose.sh prod up -d --wait
```

Метрики: `GET https://api.volleytime.app/metrics` снаружи закрыт; Prometheus (когда появится) ходит в
`volley-prod-api:4000/metrics` по сети `volley-prod` с `Authorization: Bearer $METRICS_TOKEN`; алерты —
`backend/infra/alerts.yml`.

## 9. Если что-то не так

| Симптом | Куда смотреть |
|---|---|
| `docker compose config` ругается на `required variable … is missing` | Пустое обязательное значение в `.env.<env>` |
| `migrate` упал, api не стартует | `compose.sh <env> logs migrate`; чаще всего `DATABASE_URL`/пароль или `MERCHANT_ENC_KEY` не 32 байта |
| api падает с `APP_SECRET must be set` / `METRICS_TOKEN` / `MERCHANT_ENC_KEY` | В production эти значения обязательны (`backend/src/config/config.ts`) |
| Caddy не получает сертификат | `logs caddy`: права токена Cloudflare (DNS Edit + Zone Read на зону), `ACME_EMAIL`; rate limit Let's Encrypt — ждать час; крайний случай — Origin CA Cloudflare (п. 2) |
| Сайт по `http://` не открывается | Так и должно быть: зона `.app` в HSTS-preload, браузер ходит только на `https://` |
| Cloudflare отдаёт 526 | Origin без валидного сертификата — Caddy ещё не выпустил его или не запущен |
| 502 от Cloudflare | Caddy не достучался до контейнера: `docker network inspect volley-prod` (и `volley-staging`) — там должны быть контейнеры стека и `volley-caddy` |
| Caddy не стартует: `network volley-staging not found` | Сначала `up` обоих стеков — их сети создаёт compose стека; Caddy к ним только подключается |
| Telegram не доставляет webhook | `getWebhookInfo` → `last_error_message`; `TELEGRAM_WEBHOOK_SECRET` в `.env` и у бота один и тот же (бот ставит его сам) |
| Login Widget: «Bot domain invalid» | `/setdomain` в BotFather на домен сайта этого окружения; `TG_BOT_ID_*` в GitHub = id того же бота |
| Логотип не грузится, в консоли CORS | `FILES_URL` = `https://files.<домен>`, запись `files` в DNS, Caddy отдаёт `Access-Control-Allow-Origin` для `APP_URL` |
| Rate limit 429 у всех сразу | Caddy должен быть собран с `caddy-cloudflare-ip` (`docker compose -f deploy/caddy/compose.yml build --no-cache`), иначе api видит IP Cloudflare |
| Бэкап не уходит в R2 | `logs backup`: `R2_*`, `BACKUP_REMOTE=r2:<бакет>/<папка>`, токен R2 с правом записи в бакет |
