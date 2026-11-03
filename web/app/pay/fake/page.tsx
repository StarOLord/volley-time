import type { Metadata } from 'next';
import { Button, Card, Chip, EmptyState } from '@volley/design-system';
import styles from './FakePay.module.css';

export const metadata: Metadata = {
  title: 'Тестовая оплата — Volley Time',
  robots: { index: false },
};

const METHOD: Record<string, string> = { card: 'картой', erip: 'через ЕРИП' };

/** Страница оплаты фейкового провайдера (PAYMENTS_PROVIDER=fake — локально и на тестовом стенде): сюда ведёт
 *  redirectUrl вместо bePaid. Денег нет — результат присылает webhook в формате bePaid (тест или вручную, см.
 *  backend/test/online.test.ts). «Вернуться» — на экран оплаты Mini App, он покажет статус. */
export default function FakePayPage({ searchParams }: { searchParams: { tracking_id?: string; method?: string } }) {
  const payment = searchParams.tracking_id;
  return (
    <main className={styles.page}>
      <Card variant="paper" className={styles.card}>
        <Chip tone="amber" className={styles.chip}>
          тестовый провайдер
        </Chip>
        <EmptyState
          icon="card"
          tone="amber"
          title={`Тестовая оплата ${METHOD[searchParams.method ?? ''] ?? ''}`.trim()}
          description="Деньги не списываются. Результат оплаты придёт от провайдера уведомлением (webhook) — экран оплаты в Mini App обновится сам."
          actions={
            payment ? (
              <Button size="sm" href={`/mini/pay/return?payment=${encodeURIComponent(payment)}`}>
                Вернуться к оплате
              </Button>
            ) : undefined
          }
        />
      </Card>
    </main>
  );
}
