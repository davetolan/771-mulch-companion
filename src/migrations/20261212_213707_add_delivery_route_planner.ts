import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_customers_geocode_status" AS ENUM('pending', 'success', 'failed');
  CREATE TYPE "public"."enum_delivery_routes_status" AS ENUM('planning', 'ready', 'completed');
  CREATE TABLE "delivery_routes" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"campaign_id" integer NOT NULL,
  	"driver_id" integer,
  	"color" varchar,
  	"status" "enum_delivery_routes_status" DEFAULT 'planning' NOT NULL,
  	"share_token" varchar,
  	"notes" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "drivers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"capacity" numeric NOT NULL,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "customers" ADD COLUMN "latitude" numeric;
  ALTER TABLE "customers" ADD COLUMN "longitude" numeric;
  ALTER TABLE "customers" ADD COLUMN "geocode_status" "enum_customers_geocode_status" DEFAULT 'pending';
  ALTER TABLE "customers" ADD COLUMN "geocoded_at" timestamp(3) with time zone;
  ALTER TABLE "orders" ADD COLUMN "delivery_route_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "delivery_routes_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "drivers_id" integer;
  ALTER TABLE "delivery_routes" ADD CONSTRAINT "delivery_routes_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "delivery_routes" ADD CONSTRAINT "delivery_routes_driver_id_drivers_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."drivers"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "delivery_routes_campaign_idx" ON "delivery_routes" USING btree ("campaign_id");
  CREATE INDEX "delivery_routes_driver_idx" ON "delivery_routes" USING btree ("driver_id");
  CREATE UNIQUE INDEX "delivery_routes_share_token_idx" ON "delivery_routes" USING btree ("share_token");
  CREATE INDEX "delivery_routes_updated_at_idx" ON "delivery_routes" USING btree ("updated_at");
  CREATE INDEX "delivery_routes_created_at_idx" ON "delivery_routes" USING btree ("created_at");
  CREATE INDEX "drivers_updated_at_idx" ON "drivers" USING btree ("updated_at");
  CREATE INDEX "drivers_created_at_idx" ON "drivers" USING btree ("created_at");
  ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_route_id_delivery_routes_id_fk" FOREIGN KEY ("delivery_route_id") REFERENCES "public"."delivery_routes"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_delivery_routes_fk" FOREIGN KEY ("delivery_routes_id") REFERENCES "public"."delivery_routes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_drivers_fk" FOREIGN KEY ("drivers_id") REFERENCES "public"."drivers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_delivery_route_idx" ON "orders" USING btree ("delivery_route_id");
  CREATE INDEX "payload_locked_documents_rels_delivery_routes_id_idx" ON "payload_locked_documents_rels" USING btree ("delivery_routes_id");
  CREATE INDEX "payload_locked_documents_rels_drivers_id_idx" ON "payload_locked_documents_rels" USING btree ("drivers_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "delivery_routes" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "drivers" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "delivery_routes" CASCADE;
  DROP TABLE "drivers" CASCADE;
  ALTER TABLE "orders" DROP CONSTRAINT "orders_delivery_route_id_delivery_routes_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_delivery_routes_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_drivers_fk";
  
  DROP INDEX "orders_delivery_route_idx";
  DROP INDEX "payload_locked_documents_rels_delivery_routes_id_idx";
  DROP INDEX "payload_locked_documents_rels_drivers_id_idx";
  ALTER TABLE "customers" DROP COLUMN "latitude";
  ALTER TABLE "customers" DROP COLUMN "longitude";
  ALTER TABLE "customers" DROP COLUMN "geocode_status";
  ALTER TABLE "customers" DROP COLUMN "geocoded_at";
  ALTER TABLE "orders" DROP COLUMN "delivery_route_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "delivery_routes_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "drivers_id";
  DROP TYPE "public"."enum_customers_geocode_status";
  DROP TYPE "public"."enum_delivery_routes_status";`)
}
