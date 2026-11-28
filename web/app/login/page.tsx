import type { Metadata } from 'next';
import { MobileGate } from '../_components/MobileGate/MobileGate';
import { LoginFlow } from './LoginFlow';
import { parseIntent } from './login.data';

export const metadata: Metadata = {
  title: 'Вход — Volley Time',
  description: 'Вход в кабинет организатора Volley Time через Telegram.',
};

/** Только адреса этого сайта: «/cabinet/members», «/vt-minsk». */
const safeNext = (v?: string) => (v && v.startsWith('/') && !v.startsWith('//') ? v : undefined);

/** Вход в веб-кабинет (описание — pages/login.md). `?next=` — куда вернуть после входа
 *  (ставит middleware кабинета и кнопка вступления на странице группы); `?intent=organizer` — пришёл
 *  с CTA лендинга «Создать группу». */
export default function LoginPage({ searchParams }: { searchParams: { next?: string; intent?: string } }) {
  return (
    <MobileGate>
      <LoginFlow next={safeNext(searchParams.next)} intent={parseIntent(searchParams.intent)} />
    </MobileGate>
  );
}
