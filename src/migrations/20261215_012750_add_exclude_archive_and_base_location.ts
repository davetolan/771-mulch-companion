import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "delivery_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"base_label" varchar DEFAULT 'Base of operations',
  	"base_address" varchar,
  	"base_latitude" numeric,
  	"base_longitude" numeric,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "customers" ADD COLUMN "exclude_from_delivery" boolean DEFAULT false;
  ALTER TABLE "orders" ADD COLUMN "archived" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "delivery_settings" CASCADE;
  ALTER TABLE "customers" DROP COLUMN "exclude_from_delivery";
  ALTER TABLE "orders" DROP COLUMN "archived";`)
}
