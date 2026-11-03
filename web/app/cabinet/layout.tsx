import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CabinetShell } from './_components/CabinetShell/CabinetShell';

export const metadata: Metadata = {
  title: { default: 'Кабинет организатора — Volley Time', template: '%s — Кабинет Volley Time' },
  robots: { index: false },
};

/** Кабинет организатора (макет — art/Volley Time Кабинет организатора.html, описание — pages/cabinet.md). */
export default function CabinetLayout({ children }: { children: ReactNode }) {
  return <CabinetShell>{children}</CabinetShell>;
}
