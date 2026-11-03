import { collectDefaultMetrics, Histogram, Registry } from 'prom-client';

/* Метрики Prometheus (BACKEND_PLAN §6, этап 6). Бизнес-метрики считаются при каждом опросе. */
export const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: 'volley_' });

export const httpDuration = new Histogram({
  name: 'volley_http_request_duration_seconds',
  help: 'Длительность HTTP-запросов API',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});
