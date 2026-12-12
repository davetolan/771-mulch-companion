import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_drivers_map_preference" AS ENUM('apple', 'google', 'waze');
  ALTER TABLE "drivers" ADD COLUMN "map_preference" "enum_drivers_map_preference" DEFAULT 'apple';
  ALTER TABLE "orders" ADD COLUMN "stop_order" numeric DEFAULT 0;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "drivers" DROP COLUMN "map_preference";
  ALTER TABLE "orders" DROP COLUMN "stop_order";
  DROP TYPE "public"."enum_drivers_map_preference";`)
}
