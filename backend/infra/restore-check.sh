#!/bin/sh
# Проверка восстановления: последний дамп → временная БД → схема и ключевые таблицы на месте.
# docker compose run --rm backup /infra/restore-check.sh
set -eu
: "${PGHOST:=postgres}" "${PGUSER:=volley}" "${PGDATABASE:=volley}"
export PGHOST PGUSER PGDATABASE
latest=$(ls -1t /backups/"${PGDATABASE}"-*.dump 2>/dev/null | head -1)
[ -n "$latest" ] || { echo "restore-check: нет дампов в /backups"; exit 1; }
db="restore_check_$(date +%s)"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT
pg_restore --no-owner -d "$db" "$latest"
for t in users organizations memberships events bookings payments ledger_entries credit_operations; do
  n=$(psql -d "$db" -tAc "select count(*) from $t")
  echo "  $t: $n"
done
# Инвариант: баланс credits = сумма операций
bad=$(psql -d "$db" -tAc "select count(*) from credit_accounts a where a.balance <> coalesce((select sum(delta) from credit_operations o where o.org_id = a.org_id), 0)")
[ "$bad" = "0" ] || { echo "restore-check: расхождение credits в $bad организациях"; exit 1; }
echo "restore-check: OK ($latest)"
