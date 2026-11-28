CREATE TABLE "releases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"sha" text NOT NULL,
	"version" text,
	"prev_sha" text,
	"notes" jsonb NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "releases_sha_uq" ON "releases" USING btree ("sha");--> statement-breakpoint
CREATE INDEX "releases_published_idx" ON "releases" USING btree ("published_at");