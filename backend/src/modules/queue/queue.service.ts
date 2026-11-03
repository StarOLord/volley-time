import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Queue, type JobsOptions } from 'bullmq';
import IORedis, { type Redis } from 'ioredis';
import { CONFIG, type AppConfig } from '../../config/config';

/* Очереди BullMQ. Имена нейтральные (§2). Обработчики — в worker (main.worker.ts). */
export const QUEUES = {
  notificationsSend: 'notifications-send',
  exportsBuild: 'exports-build',
} as const;

export interface JobData {
  [QUEUES.notificationsSend]: { notificationId: string };
  [QUEUES.exportsBuild]: { exportId: string };
}

export function redisConnection(url: string): Redis {
  return new IORedis(url, { maxRetriesPerRequest: null, lazyConnect: true });
}

@Injectable()
export class QueueService implements OnApplicationShutdown {
  readonly connection: Redis;
  private readonly queues = new Map<string, Queue>();

  constructor(@Inject(CONFIG) config: AppConfig) {
    this.connection = redisConnection(config.REDIS_URL);
  }

  queue<N extends keyof JobData>(name: N): Queue<JobData[N]> {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, {
        connection: this.connection,
        defaultJobOptions: { attempts: 5, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 1000, removeOnFail: 5000 },
      });
      this.queues.set(name, q);
    }
    return q as Queue<JobData[N]>;
  }

  add<N extends keyof JobData>(name: N, data: JobData[N], opts?: JobsOptions) {
    // Типы BullMQ для имени задачи слишком строгие при дженерике очереди
    return (this.queue(name) as Queue).add(name, data, opts);
  }

  async ping() {
    if (this.connection.status === 'wait') await this.connection.connect();
    return this.connection.ping();
  }

  async onApplicationShutdown() {
    await Promise.all([...this.queues.values()].map(q => q.close()));
    this.connection.disconnect();
  }
}

@Global()
@Module({ providers: [QueueService], exports: [QueueService] })
export class QueueModule {}
