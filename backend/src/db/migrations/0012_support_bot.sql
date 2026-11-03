ALTER TABLE "support_messages" ADD COLUMN "bot" text DEFAULT 'main' NOT NULL;--> statement-breakpoint
ALTER TABLE "support_threads" ADD COLUMN "bot" text DEFAULT 'main' NOT NULL;