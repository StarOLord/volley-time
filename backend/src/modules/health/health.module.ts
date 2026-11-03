import { Controller, Get, Inject, Module } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { Public } from '../auth/auth.decorators';
import { QueueService } from '../queue/queue.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly queues: QueueService,
  ) {}

  @Public()
  @Get()
  async health() {
    const check = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        return 'ok';
      } catch {
        return 'down';
      }
    };
    const [db, redis] = await Promise.all([check(() => this.db.execute(sql`select 1`)), check(() => this.queues.ping())]);
    return { status: db === 'ok' && redis === 'ok' ? 'ok' : 'degraded', db, redis };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
