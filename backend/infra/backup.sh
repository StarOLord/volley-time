#!/bin/sh
# Бэкап Postgres: ежедневный pg_dump (custom format) в /backups, хранение BACKUP_KEEP_DAYS дней.
# Запускается сервисом backup в docker-compose; вручную: docker compose run --rm backup /infra/backup.sh once
# BACKUP_REMOTE (rclone-путь, например r2:volley-backups/prod) — копия каждого дампа вне сервера и ротация там
# BACKUP_REMOTE_KEEP_DAYS дней; remote описывается переменными RCLONE_CONFIG_<NAME>_* (deploy/compose.yml).
# Без rclone в образе (локальный docker-compose.yml) или с пустым BACKUP_REMOTE — только локальные дампы.
set -eu
: "${PGHOST:=postgres}" "${PGUSER:=volley}" "${PGDATABASE:=volley}" "${BACKUP_KEEP_DAYS:=14}" "${BACKUP_AT:=03:30}"
: "${BACKUP_REMOTE:=}" "${BACKUP_REMOTE_KEEP_DAYS:=30}"
export PGHOST PGUSER PGDATABASE

upload() {
  [ -n "$BACKUP_REMOTE" ] || return 0
  if ! command -v rclone >/dev/null 2>&1; then
    echo "backup: BACKUP_REMOTE задан, но rclone в образе нет — копия не сделана" >&2
    return 0
  fi
  # Ошибка копирования не роняет цикл: локальный дамп уже есть, следующая попытка — завтра
  if rclone copyto "$1" "$BACKUP_REMOTE/$(basename "$1")" --retries 5 --low-level-retries 10 -q; then
    echo "backup: копия → $BACKUP_REMOTE/$(basename "$1")"
    rclone delete "$BACKUP_REMOTE" --min-age "${BACKUP_REMOTE_KEEP_DAYS}d" --include "${PGDATABASE}-*.dump" -q \
      || echo "backup: ротация в $BACKUP_REMOTE не удалась" >&2
  else
    echo "backup: не удалось скопировать $1 в $BACKUP_REMOTE" >&2
  fi
}

dump() {
  ts=$(date -u +%Y%m%d-%H%M%S)
  file="/backups/${PGDATABASE}-${ts}.dump"
  if ! pg_dump -Fc -f "${file}.part"; then
    rm -f "${file}.part"
    echo "backup: pg_dump не удался — дампа нет" >&2
    return 1
  fi
  mv "${file}.part" "$file"
  echo "backup: $file ($(du -h "$file" | cut -f1))"
  find /backups -name "${PGDATABASE}-*.dump" -mtime +"$BACKUP_KEEP_DAYS" -delete
  upload "$file"
}

case "${1:-}" in
  "") ;;              # без аргументов — ежедневный цикл ниже
  once) dump; exit 0 ;;
  # Скрипт — ENTRYPOINT образа: `docker compose run --rm backup /infra/restore-check.sh`,
  # `… backup /infra/backup.sh once`, `… backup rclone ls r2:…` приходят сюда аргументами — выполнить их
  *) exec "$@" ;;
esac
while true; do
  now=$(date -u +%H:%M)
  if [ "$now" = "$BACKUP_AT" ]; then dump; sleep 61; fi
  sleep 30
done
