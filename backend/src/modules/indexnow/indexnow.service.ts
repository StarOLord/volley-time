import { Inject, Injectable, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import { CONFIG, type AppConfig } from '../../config/config';
import type { organizations } from '../../db/schema';
import { citySlug } from '../../shared/city-slug';

type Org = typeof organizations.$inferSelect;

/* IndexNow (Яндекс, Bing; Google — нет): сообщить поисковику, что страница группы /<slug> и страница
   её города /players/<город> изменились, — чтобы новая группа попала в индекс за часы, а не за дни.
   Только prod: без INDEXNOW_KEY выключено. Пинг откладывается на INDEXNOW_DELAY_SEC (страницы — ISR 30 с),
   адреса за это время копятся и уходят одним запросом. Fire-and-forget: ошибка — только в лог.
   Описание — pages/seo.md → «Быстрая индексация». */
@Injectable()
export class IndexNowService implements OnModuleDestroy {
  private readonly log = new Logger('IndexNow');
  private readonly pending = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  get enabled() {
    return !!this.config.INDEXNOW_KEY;
  }

  /** Группа создана или изменилась: before — до изменения (null — новая). Страницы уходят, если группа
   *  в каталоге до или после: скрытие тоже повод для переобхода — страница закрылась от индекса. */
  orgChanged(before: Org | null, after: Org) {
    if (!this.enabled) return;
    if (![before, after].some(o => o && isPublic(o))) return;
    const urls = new Set<string>();
    for (const o of [before, after]) {
      if (!o) continue;
      urls.add(this.url(`/${o.slug}`));
      const city = citySlug(o.city);
      if (city) urls.add(this.url(`/players/${city}`));
    }
    this.submit([...urls]);
  }

  submit(urls: string[]) {
    if (!this.enabled || !urls.length) return;
    urls.forEach(u => this.pending.add(u));
    this.timer ??= setTimeout(() => void this.flush(), this.config.INDEXNOW_DELAY_SEC * 1000).unref();
  }

  /** Отправить накопленное. Ждать не обязательно: ошибки не выходят наружу. */
  async flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const urlList = [...this.pending];
    this.pending.clear();
    if (!urlList.length) return;
    const site = new URL(this.config.APP_URL);
    try {
      const res = await fetch(this.config.INDEXNOW_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: site.host, key: this.config.INDEXNOW_KEY, keyLocation: this.url('/indexnow-key.txt'), urlList }),
        signal: AbortSignal.timeout(10_000),
      });
      // 200 — принято, 202 — принято, ключ ещё проверяется
      if (!res.ok) this.log.warn(`IndexNow ${res.status}: ${(await res.text()).slice(0, 300)}`);
      else this.log.log(`IndexNow: ${urlList.length} адрес(ов) на переобход`);
    } catch (e) {
      this.log.warn(`IndexNow недоступен: ${(e as Error).message}`);
    }
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pending.clear();
  }

  private url(path: string) {
    return `${this.config.APP_URL.replace(/\/+$/, '')}${path}`;
  }
}

/** Видна в каталоге и индексируется — те же условия, что у CatalogService.list (кроме вида спорта). */
const isPublic = (o: Org) => o.listed && !o.archivedAt && !o.blockedAt && !o.catalogHiddenAt;

@Module({ providers: [IndexNowService], exports: [IndexNowService] })
export class IndexNowModule {}
