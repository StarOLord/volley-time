CREATE TABLE "support_threads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"chat_id" bigint NOT NULL,
	"topic_id" integer NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"last_user_at" timestamp with time zone,
	"last_reply_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "support_threads" ADD CONSTRAINT "support_threads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "support_threads_user_uq" ON "support_threads" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "support_threads_topic_uq" ON "support_threads" USING btree ("chat_id","topic_id");