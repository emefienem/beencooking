-- CreateTable
CREATE TABLE "risk_score_history" (
    "id" TEXT NOT NULL,
    "risk_score_id" TEXT NOT NULL,
    "payment_intent_id" TEXT NOT NULL,
    "payment_actor_id" TEXT,
    "phase" "RiskPhase" NOT NULL,
    "context" JSONB,
    "score" INTEGER NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "amountScore" INTEGER NOT NULL,
    "velocityScore" INTEGER NOT NULL,
    "deviceScore" INTEGER NOT NULL,
    "ipScore" INTEGER NOT NULL,
    "locationScore" INTEGER NOT NULL,
    "actorHistoryScore" INTEGER,
    "rulesTriggered" TEXT[],
    "signals" JSONB NOT NULL,
    "ipAddress" TEXT,
    "country" TEXT,
    "deviceFingerprint" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_score_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "risk_score_history_payment_intent_id_idx" ON "risk_score_history"("payment_intent_id");

-- CreateIndex
CREATE INDEX "risk_score_history_payment_actor_id_idx" ON "risk_score_history"("payment_actor_id");

-- CreateIndex
CREATE INDEX "risk_score_history_score_idx" ON "risk_score_history"("score");
