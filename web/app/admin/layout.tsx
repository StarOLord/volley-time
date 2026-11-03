import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from './_components/AdminShell/AdminShell';

export const metadata: Metadata = {
  title: { default: 'Админка — Volley Time', template: '%s — Админка Volley Time' },
  robots: { index: false },
};

/** Админка платформы (описание — pages/admin.md): организации, счета, пользователи, журнал. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
