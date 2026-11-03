-- Цены пакетов credits (решение продукта 15.10.2026): 5 событий в неделю (~22 в месяц) по пакету
-- «30» обходятся организатору примерно в 60 Br в месяц. 10 — 3,00 Br за событие, 30 — 2,73, 100 — 2,50.
UPDATE "credit_packages" SET "price_kop" = 3000, "badge" = NULL WHERE "credits" = 10;--> statement-breakpoint
UPDATE "credit_packages" SET "price_kop" = 8200, "badge" = 'Популярный' WHERE "credits" = 30;--> statement-breakpoint
UPDATE "credit_packages" SET "price_kop" = 25000, "badge" = '−17%' WHERE "credits" = 100;
