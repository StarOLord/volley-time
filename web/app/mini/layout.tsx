import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Script from 'next/script';
import { MiniStage } from './_components/MiniStage/MiniStage';

export const metadata: Metadata = {
  title: 'Mini App — Volley Time',
  description: 'Telegram Mini App Volley Time: расписание, запись, оплата и абонементы для игрока; события, оплаты и касса для организатора.',
};

/** Mini App: экраны игрока (/mini) и организатора (/mini/org) в оболочке Phone.
 *  Внутри Telegram — во весь экран; в браузере на широком экране — в корпусе телефона. */
export default function MiniLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <MiniStage>{children}</MiniStage>
    </>
  );
}
