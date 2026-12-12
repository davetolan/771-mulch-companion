import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "scout_email_send_logs" DROP CONSTRAINT "scout_email_send_logs_email_campaign_id_scout_email_campaigns_id_fk";
  
  ALTER TABLE "users" ADD COLUMN "reset_password_requested_at" timestamp(3) with time zone;
  ALTER TABLE "scout_email_send_logs" ADD CONSTRAINT "scout_email_send_logs_email_campaign_id_scout_email_a740dbab_fk" FOREIGN KEY ("email_campaign_id") REFERENCES "public"."scout_email_campaigns"("id") ON DELETE set null ON UPDATE no action;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "scout_email_send_logs" DROP CONSTRAINT "scout_email_send_logs_email_campaign_id_scout_email_a740dbab_fk";
  
  ALTER TABLE "scout_email_send_logs" ADD CONSTRAINT "scout_email_send_logs_email_campaign_id_scout_email_campaigns_id_fk" FOREIGN KEY ("email_campaign_id") REFERENCES "public"."scout_email_campaigns"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users" DROP COLUMN "reset_password_requested_at";`)
}
