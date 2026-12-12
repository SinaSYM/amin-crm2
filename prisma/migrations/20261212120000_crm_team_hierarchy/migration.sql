ALTER TABLE "User" ADD COLUMN "project_manager_id" TEXT;
ALTER TABLE "SignupRequest" ADD COLUMN "desired_role" "UserRole" NOT NULL DEFAULT 'SALES_AGENT';

CREATE INDEX "User_project_manager_id_idx" ON "User"("project_manager_id");
ALTER TABLE "User" ADD CONSTRAINT "User_project_manager_id_fkey"
  FOREIGN KEY ("project_manager_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
