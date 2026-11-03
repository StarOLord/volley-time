# Caddy с двумя модулями: DNS-01 через Cloudflare (сертификат *.домен без зависимости от прокси) и
# список IP Cloudflare для trusted_proxies (настоящий IP клиента доходит до rate limit в api).
FROM caddy:2.10-builder AS builder
RUN xcaddy build \
    --with github.com/caddy-dns/cloudflare \
    --with github.com/WeidiDeng/caddy-cloudflare-ip

FROM caddy:2.10-alpine
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
