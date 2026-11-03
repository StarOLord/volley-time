CREATE TABLE "support_messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"thread_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"author_id" uuid,
	"text" text DEFAULT '' NOT NULL,
	"attachment" jsonb,
	"source" text,
	"tg_message_id" integer,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "support_threads_topic_uq";--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "settings" SET DEFAULT '{"subscriptionsEnabled":true,"maxSeatsPerPlayer":2,"cancelCutoffMin":240,"paymentMethods":{"cash":true,"transfer":true,"erip":false,"card":false},"transferDetails":"","erip":{"link":null,"account":"","path":""},"notifyOrganizers":{"telegram":true}}'::jsonb;--> statement-breakpoint
ALTER TABLE "support_threads" ALTER COLUMN "status" SET DEFAULT 'new';--> statement-breakpoint
-- Обращения из группы поддержки: open → new / in_progress (был ответ), closed → resolved. Тексты переписки остались в Telegram
UPDATE "support_threads" SET "status" = CASE WHEN "status" = 'closed' THEN 'resolved' WHEN "last_reply_at" IS NOT NULL THEN 'in_progress' ELSE 'new' END;--> statement-breakpoint
ALTER TABLE "support_threads" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "support_threads" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support_threads" ADD COLUMN "resolved_by" uuid;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_thread_id_support_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."support_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_messages_thread_idx" ON "support_messages" USING btree ("thread_id","created_at");--> statement-breakpoint
ALTER TABLE "support_threads" ADD CONSTRAINT "support_threads_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_threads_status_idx" ON "support_threads" USING btree ("status","last_user_at");--> statement-breakpoint
ALTER TABLE "support_threads" DROP COLUMN "chat_id";--> statement-breakpoint
ALTER TABLE "support_threads" DROP COLUMN "topic_id";