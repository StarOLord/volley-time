#!/usr/bin/env bash
# Пассивная проверка живого сайта: только GET/HEAD, без перебора и без записи — безопасно для prod.
# Использование: passive_probe.sh <host> [api_host] [files_host]
#   passive_probe.sh volleytime.app            (api./files. подставятся сами)
#   passive_probe.sh localhost:3010            (локальный стенд, http)
set -u
HOST="${1:?укажите хост, например volleytime.app}"
case "$HOST" in localhost*|127.*) SCHEME=http ;; *) SCHEME=https ;; esac
API="${2:-api.$HOST}"
FILES="${3:-files.$HOST}"
BASE="$SCHEME://$HOST"
UA="security-audit-passive/1.0"
C=(curl -s -m 15 -A "$UA")

section() { printf '\n=== %s ===\n' "$1"; }

section "Заголовки безопасности: $BASE/"
H=$("${C[@]}" -D - -o /dev/null "$BASE/")
for h in strict-transport-security content-security-policy x-content-type-options \
         x-frame-options referrer-policy permissions-policy server x-powered-by; do
  v=$(printf '%s' "$H" | grep -i "^$h:" | head -1 | tr -d '\r')
  if [ -n "$v" ]; then echo "  есть   $v"; else echo "  НЕТ    $h"; fi
done
echo "  Set-Cookie:"; printf '%s' "$H" | grep -i '^set-cookie:' | sed 's/=[^;]*/=<…>/' | sed 's/^/    /'

section "Служебные пути (ожидается 404/403/редирект)"
for p in /.env /.git/HEAD /.git/config /api/docs /api/v1/docs /api/docs-json /_next/static/../../.env \
         /server.js /package.json /backup.sql /admin /cabinet /api/v1/health /api/v1/me; do
  code=$("${C[@]}" -o /dev/null -w '%{http_code}' "$BASE$p")
  echo "  $code  $p"
done

section "Open redirect на /login?next="
for n in '//example.org' '/\example.org' 'https://example.org'; do
  loc=$("${C[@]}" -o /dev/null -w '%{redirect_url}' "$BASE/login?next=$(printf '%s' "$n" | sed 's#/#%2F#g;s#\\#%5C#g;s#:#%3A#g')")
  echo "  next=$n -> ${loc:-(нет редиректа)}"
done

section "CORS api через сайт: чужой Origin"
"${C[@]}" -D - -o /dev/null -H 'Origin: https://evil.example' "$BASE/api/v1/health" \
  | grep -i '^access-control-' | sed 's/^/  /' || true
echo "  (пусто — хорошо; отражение evil.example + credentials — находка)"

if [ "$SCHEME" = https ]; then
  section "Api-хост $API (наружу только /health, вебхуки, /telegram/*)"
  for p in /health /api/v1/me /api/docs /api/v1/orgs; do
    echo "  $("${C[@]}" -o /dev/null -w '%{http_code}' "https://$API$p")  $p"
  done

  section "Files-хост $FILES: анонимный листинг"
  code=$("${C[@]}" -o /tmp/.vt_probe_list -w '%{http_code}' "https://$FILES/")
  echo "  GET / -> $code $(grep -o '<ListBucketResult' /tmp/.vt_probe_list 2>/dev/null | head -1)"
  rm -f /tmp/.vt_probe_list

  section "TLS"
  echo | openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null \
    | openssl x509 -noout -subject -issuer -enddate 2>/dev/null | sed 's/^/  /'
  for v in tls1 tls1_1; do
    if echo | openssl s_client -connect "$HOST:443" -servername "$HOST" "-$v" >/dev/null 2>&1; then
      echo "  ВНИМАНИЕ: принимается $v"; else echo "  $v отклонён"; fi
  done

  section "DNS"
  for r in A AAAA CAA TXT; do echo "  $r: $(dig +short "$HOST" "$r" 2>/dev/null | tr '\n' ' ')"; done
  echo "  _dmarc: $(dig +short "_dmarc.$HOST" TXT 2>/dev/null | tr '\n' ' ')"
fi

echo
echo "Это сырые данные. Каждую аномалию подтвердить по коду/конфигу, прежде чем писать находку."
