#!/usr/bin/env bash
# docker compose для одного стека: deploy/scripts/compose.sh <prod|staging> <команда compose…>
#   deploy/scripts/compose.sh prod ps
#   deploy/scripts/compose.sh staging logs -f --tail 100 api
#   deploy/scripts/compose.sh prod run --rm backup /infra/restore-check.sh
set -euo pipefail
env_name="${1:-}"
case "$env_name" in
  prod|staging) ;;
  *) echo "usage: $0 <prod|staging> <docker compose args…>" >&2; exit 2 ;;
esac
shift
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$dir/.env.$env_name"
[ -f "$env_file" ] || { echo "нет $env_file — скопируйте из .env.$env_name.example и заполните" >&2; exit 1; }
exec docker compose -p "volley-$env_name" --env-file "$env_file" -f "$dir/compose.yml" "$@"
