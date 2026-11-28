CREATE TABLE "bot_receipts" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"receipt_key" text NOT NULL,
	"receipt_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone,
	"payment_id" uuid
);
--> statement-breakpoint
ALTER TABLE "bot_receipts" ADD CONSTRAINT "bot_receipts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bot_receipts" ADD CONSTRAINT "bot_receipts_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;