#!/usr/bin/env bash
# Обновление стека на сервере: deploy/scripts/deploy.sh <prod|staging> <backend_tag> <web_tag>
# Вызывает GitHub Actions по SSH (deploy.yml); руками — так же, например откат на прошлый sha:
#   deploy/scripts/deploy.sh prod 1a2b3c4d5e6f prod-1a2b3c4d5e6f
# Записывает теги в deploy/.env.<env>, тянет образы, прогоняет миграции (сервис migrate) и перезапускает
# только изменившиеся контейнеры; ждёт healthcheck и проверяет /health api и bot; перечитывает Caddyfile.
set -euo pipefail
env_name="${1:?prod|staging}"
backend_tag="${2:?backend tag}"
web_tag="${3:?web tag}"
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
compose="$dir/scripts/compose.sh"
env_file="$dir/.env.$env_name"
[ -f "$env_file" ] || { echo "нет $env_file" >&2; exit 1; }

sed -i.bak -e "s|^BACKEND_TAG=.*|BACKEND_TAG=$backend_tag|" -e "s|^WEB_TAG=.*|WEB_TAG=$web_tag|" "$env_file" && rm -f "$env_file.bak"
grep -q "^BACKEND_TAG=$backend_tag$" "$env_file" || { echo "в $env_file нет строки BACKEND_TAG=" >&2; exit 1; }
grep -q "^WEB_TAG=$web_tag$" "$env_file" || { echo "в $env_file нет строки WEB_TAG=" >&2; exit 1; }

echo "== $env_name: backend=$backend_tag web=$web_tag"
"$compose" "$env_name" config -q
"$compose" "$env_name" pull --quiet
# migrate запустится как зависимость api/worker/bot (service_completed_successfully) до их старта
"$compose" "$env_name" up -d --remove-orphans --wait --wait-timeout 300 api worker bot web backup
"$compose" "$env_name" ps

echo "== health"
"$compose" "$env_name" exec -T api wget -qO- http://127.0.0.1:4000/health; echo
"$compose" "$env_name" exec -T bot wget -qO- http://127.0.0.1:4001/health; echo

# Caddyfile мог измениться вместе с deploy/ — перечитать без перезапуска (если Caddy запущен)
if docker ps --format '{{.Names}}' | grep -qx volley-caddy; then
  docker exec volley-caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null && echo "== caddy: конфиг перечитан"
fi

docker image prune -f >/dev/null
echo "== $env_name: готово"
