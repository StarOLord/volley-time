'use client';

import { Suspense } from 'react';
import { LedgerEntryForm } from './_components/LedgerEntryForm/LedgerEntryForm';

/** Новая запись в кассе. useSearchParams (?kind=income|expense) в Next 14 требует границы Suspense. */
export default function LedgerNewPage() {
  return (
    <Suspense fallback={null}>
      <LedgerEntryForm />
    </Suspense>
  );
}
