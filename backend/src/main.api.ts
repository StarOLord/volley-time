import 'reflect-metadata';
import { SwaggerModule } from '@nestjs/swagger';
import { buildOpenApi, createApiApp } from './app.factory';
import { loadConfig } from './config/config';
import { initSentry } from './shared/sentry';

async function main() {
  const config = loadConfig();
  initSentry(config, 'api');
  const app = await createApiApp(config);
  if (!config.isProd) SwaggerModule.setup('api/docs', app, buildOpenApi(app));
  await app.listen(config.API_PORT, '0.0.0.0');
}

void main();
