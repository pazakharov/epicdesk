ALTER TABLE "tasks" DROP CONSTRAINT "tasks_status_id_project_statuses_id_fk";
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_status_id_project_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."project_statuses"("id") ON DELETE cascade ON UPDATE no action;