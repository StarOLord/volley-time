-- Служебные адреса сайта (RESERVED_SLUGS в src/shared/slug.ts). Раньше их клал только сид, и на prod
-- (SEED=0) таблица была пустой: группа «Демо» получила slug demo, и /demo показывал страницу-пример.
INSERT INTO "reserved_slugs" ("slug") VALUES
  ('admin'), ('cabinet'), ('clubs'), ('demo'), ('login'), ('mini'), ('pay'), ('players'), ('privacy'), ('terms'),
  ('api'), ('app'), ('help'), ('support'), ('static'), ('files'), ('health'), ('telegram'), ('sitemap'), ('robots')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Группы, которые уже заняли служебный адрес, — на первый свободный «<slug>-2», «-3»… (как pickSlug)
DO $$
DECLARE
  org record;
  n int;
  candidate text;
BEGIN
  FOR org IN SELECT o.id, o.slug FROM organizations o JOIN reserved_slugs r ON r.slug = o.slug LOOP
    n := 2;
    LOOP
      candidate := org.slug || '-' || n;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM organizations WHERE slug = candidate)
        AND NOT EXISTS (SELECT 1 FROM reserved_slugs WHERE slug = candidate);
      n := n + 1;
    END LOOP;
    UPDATE organizations SET slug = candidate, updated_at = now() WHERE id = org.id;
  END LOOP;
END $$;
