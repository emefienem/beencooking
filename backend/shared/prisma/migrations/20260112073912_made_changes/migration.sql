-- CreateTable
CREATE TABLE "admin_role_history" (
    "id" TEXT NOT NULL,
    "admin_user_id" TEXT NOT NULL,
    "previousRole" "AdminRole" NOT NULL,
    "newRole" "AdminRole" NOT NULL,
    "changed_by" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_role_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_emergency_control" (
    "id" TEXT NOT NULL,
    "globalDisabled" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "activatedBy" TEXT,
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_emergency_control_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_role_history_admin_user_id_idx" ON "admin_role_history"("admin_user_id");

-- CreateIndex
CREATE INDEX "admin_role_history_changed_by_idx" ON "admin_role_history"("changed_by");

-- CreateIndex
CREATE INDEX "admin_role_history_createdAt_idx" ON "admin_role_history"("createdAt");
