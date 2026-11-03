import { CreateBucketCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CONFIG, type AppConfig } from '../../config/config';
import { Errors } from '../../shared/errors';

/* S3-совместимое хранилище (SeaweedFS локально): логотипы организаций, выгрузки отчётов.
   Загрузка — presigned PUT прямо из браузера; в БД — только ключ объекта. */
@Injectable()
export class StorageService implements OnApplicationBootstrap {
  private readonly s3: S3Client | null;
  private readonly presigner: S3Client | null;
  private readonly log = new Logger('Storage');

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {
    const client = (endpoint: string) =>
      new S3Client({
        endpoint,
        region: config.S3_REGION,
        forcePathStyle: true,
        credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
        // Без checksum в presigned URL: браузер не знает тело заранее, S3-совместимые хранилища отвечают BadDigest
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    this.s3 = config.S3_ENDPOINT ? client(config.S3_ENDPOINT) : null;
    this.presigner = config.S3_PRESIGN_ENDPOINT ? client(config.S3_PRESIGN_ENDPOINT) : this.s3;
  }

  /** Бакет — при старте api, без падения: хранилище нужно только для логотипов и выгрузок. */
  async onApplicationBootstrap() {
    if (!this.s3 || this.config.NODE_ENV === 'test') return;
    const Bucket = this.config.S3_BUCKET;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket }));
    } catch {
      await this.s3.send(new CreateBucketCommand({ Bucket })).catch(e => this.log.warn(`bucket ${Bucket}: ${String(e)}`));
    }
  }

  /** Приватные файлы (выгрузки): S3, а без него (локально, тесты) — папка STORAGE_LOCAL_DIR. Отдаются через API. */
  async put(key: string, body: Buffer, contentType: string) {
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.config.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));
      return;
    }
    const file = this.localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
  }

  async get(key: string): Promise<Buffer> {
    if (this.s3) {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.config.S3_BUCKET, Key: key }));
      return Buffer.from(await res.Body!.transformToByteArray());
    }
    return readFile(this.localPath(key));
  }

  private localPath(key: string) {
    const root = this.config.STORAGE_LOCAL_DIR || path.join(tmpdir(), 'volley-storage');
    const file = path.resolve(root, key);
    if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error('bad storage key');
    return file;
  }

  publicUrl(key: string | null | undefined): string | null {
    if (!key) return null;
    // Демо-логотипы сидов лежат в web/public
    if (key.startsWith('/')) return key;
    return this.config.S3_PUBLIC_URL ? `${this.config.S3_PUBLIC_URL.replace(/\/$/, '')}/${key}` : null;
  }

  async presignUpload(prefix: string, contentType: string) {
    if (!this.presigner) throw Errors.conflict('storage_unavailable', 'Хранилище файлов не настроено');
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[contentType];
    if (!ext) throw Errors.invalid('Поддерживаются PNG, JPEG, WebP и SVG');
    const key = `${prefix}/${randomUUID()}.${ext}`;
    const url = await getSignedUrl(this.presigner, new PutObjectCommand({ Bucket: this.config.S3_BUCKET, Key: key, ContentType: contentType }), {
      expiresIn: 600,
    });
    return { key, url, expiresIn: 600 };
  }
}
