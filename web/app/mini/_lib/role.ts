'use client';

/* ---------- Роль в Mini App: игрок или организатор ----------
   Роль — это раздел: /mini — игрок, /mini/org — организатор. Последний раздел запоминается в браузере,
   и следующий запуск Mini App без параметра открывает его же: организатор не ищет каждый раз
   «Управление группой». Ссылка запуска с параметром (startapp=organizer / org_<code>) важнее памяти. */

export type MiniRole = 'player' | 'org';

const STORAGE_KEY = 'vt-mini-role';

export function rememberRole(role: MiniRole) {
  try {
    window.localStorage.setItem(STORAGE_KEY, role);
  } catch {
    /* хранилище недоступно — запуск откроется по ссылке, как раньше */
  }
}

export function savedRole(): MiniRole | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'org' || v === 'player' ? v : null;
  } catch {
    return null;
  }
}
