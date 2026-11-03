CREATE TABLE "org_merchants" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"provider" text DEFAULT 'bepaid' NOT NULL,
	"shop_id" text NOT NULL,
	"secret_key_enc" text NOT NULL,
	"public_key" text,
	"erip_service_no" text,
	"test_mode" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"connected_by" uuid,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_webhooks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"org_id" uuid,
	"payment_id" uuid,
	"payload" jsonb NOT NULL,
	"result" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_uid" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider_data" jsonb;--> statement-breakpoint
ALTER TABLE "org_merchants" ADD CONSTRAINT "org_merchants_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_merchants" ADD CONSTRAINT "org_merchants_connected_by_users_id_fk" FOREIGN KEY ("connected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_webhooks" ADD CONSTRAINT "payment_webhooks_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_webhooks" ADD CONSTRAINT "payment_webhooks_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_webhooks_external_uq" ON "payment_webhooks" USING btree ("provider","external_id");