# Бэкап Postgres + rclone (копия дампов в Cloudflare R2). Скрипты — backend/infra (те же, что локально).
# Сборка из корня репозитория: docker build -f deploy/backup/Dockerfile .
FROM postgres:16-alpine
RUN apk add --no-cache rclone
COPY backend/infra/backup.sh backend/infra/restore-check.sh /infra/
RUN chmod +x /infra/backup.sh /infra/restore-check.sh
ENTRYPOINT ["/infra/backup.sh"]
