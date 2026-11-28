/* ---------- Роль в Mini App: игрок или организатор ----------
   Роль — это раздел: /mini — игрок, /mini/org — организатор. При запуске администратор группы всегда
   попадает в режим организатора (MiniStage → StartRole); ссылка запуска с параметром
   (startapp=organizer / player / org_<code>) важнее. */

export type MiniRole = 'player' | 'org';
