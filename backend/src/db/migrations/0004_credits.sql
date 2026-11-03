CREATE TABLE "credit_operations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"delta" integer NOT NULL,
	"event_id" uuid,
	"purchase_id" uuid,
	"comment" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_packages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"credits" integer NOT NULL,
	"price_kop" integer NOT NULL,
	"currency" text DEFAULT 'BYN' NOT NULL,
	"badge" text,
	"featured" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_purchases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"package_id" uuid NOT NULL,
	"credits" integer NOT NULL,
	"price_kop" integer NOT NULL,
	"currency" text NOT NULL,
	"invoice_number" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by" uuid NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credit_operations" ADD CONSTRAINT "credit_operations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_operations" ADD CONSTRAINT "credit_operations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_operations" ADD CONSTRAINT "credit_operations_purchase_id_credit_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."credit_purchases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_operations" ADD CONSTRAINT "credit_operations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_purchases" ADD CONSTRAINT "credit_purchases_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_purchases" ADD CONSTRAINT "credit_purchases_package_id_credit_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."credit_packages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_purchases" ADD CONSTRAINT "credit_purchases_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_purchases" ADD CONSTRAINT "credit_purchases_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_operations_org_idx" ON "credit_operations" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "credit_operations_spend_uq" ON "credit_operations" USING btree ("event_id") WHERE "credit_operations"."kind" = 'spend';--> statement-breakpoint
CREATE UNIQUE INDEX "credit_operations_refund_uq" ON "credit_operations" USING btree ("event_id") WHERE "credit_operations"."kind" = 'refund';--> statement-breakpoint
CREATE UNIQUE INDEX "credit_purchases_invoice_uq" ON "credit_purchases" USING btree ("invoice_number");--> statement-breakpoint
CREATE INDEX "credit_purchases_status_idx" ON "credit_purchases" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "credit_accounts" ADD CONSTRAINT "credit_accounts_balance_ck" CHECK ("credit_accounts"."balance" >= 0);--> statement-breakpoint
-- Баланс = сумма операций: существующим балансам — операция «Начальный баланс»
INSERT INTO "credit_operations" ("id", "org_id", "kind", "delta", "comment", "created_at")
SELECT gen_random_uuid(), "org_id", 'grant', "balance", 'Начальный баланс', now() FROM "credit_accounts" WHERE "balance" > 0;--> statement-breakpoint
-- Пакеты credits (web/app/cabinet/billing/billing.data.ts)
INSERT INTO "credit_packages" ("id", "credits", "price_kop", "badge", "featured", "sort") VALUES
  (gen_random_uuid(), 10, 5000, NULL, false, 1),
  (gen_random_uuid(), 30, 12000, 'Популярный', true, 2),
  (gen_random_uuid(), 100, 35000, '−30%', false, 3);
