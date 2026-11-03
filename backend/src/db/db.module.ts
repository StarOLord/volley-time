import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import type { Sql } from 'postgres';
import { CONFIG, type AppConfig } from '../config/config';
import { createDb, DB, PG } from './db';

@Global()
@Module({
  providers: [
    {
      provide: PG,
      inject: [CONFIG],
      useFactory: (c: AppConfig) => createDb(c.DATABASE_URL),
    },
    { provide: DB, inject: [PG], useFactory: (x: ReturnType<typeof createDb>) => x.db },
  ],
  exports: [DB, PG],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(PG) private readonly pg: { client: Sql }) {}
  async onApplicationShutdown() {
    await this.pg.client.end({ timeout: 5 });
  }
}
