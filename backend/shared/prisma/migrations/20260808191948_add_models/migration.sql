-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MERCHANT', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN', 'RISK_OPS', 'SUPPORT');

-- CreateEnum
CREATE TYPE "SupportedCountry" AS ENUM ('DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PT', 'NG', 'KE', 'GH', 'ZA', 'EG');

-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('EUR', 'NGN', 'KES', 'GHS', 'ZAR', 'EGP');

-- CreateEnum
CREATE TYPE "PaymentIntentStatus" AS ENUM ('REQUIRES_CONFIRMATION', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('SUCCEEDED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTE_OPEN', 'CHARGEBACK');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CARD', 'BANK_TRANSFER', 'WALLET');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'MERCHANT_WON', 'CUSTOMER_WON');

-- CreateEnum
CREATE TYPE "WebhookStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'RETRYING', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ApiKeyEnvironment" AS ENUM ('TEST', 'LIVE');

-- CreateEnum
CREATE TYPE "Environment" AS ENUM ('TEST', 'LIVE');

-- CreateEnum
CREATE TYPE "KYCStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'APPROVED', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "KYCSubmissionStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'MORE_INFO_NEEDED');

-- CreateEnum
CREATE TYPE "MerchantTier" AS ENUM ('NEW', 'VERIFIED', 'ENTERPRISE', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'BLOCKED');

-- CreateEnum
CREATE TYPE "RiskPhase" AS ENUM ('INTENT', 'TRANSACTION', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('ONE_TIME', 'RECURRING');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAUSED', 'PAST_DUE', 'CANCELLED', 'EXPIRED', 'INCOMPLETE');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'PENDING', 'PAID', 'FAILED', 'VOID', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SubscriptionPlanStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PaymentEventType" AS ENUM ('INTENT_CREATED', 'INTENT_CONFIRMED', 'RISK_STARTED', 'RISK_COMPLETED', 'PROVIDER_REQUEST', 'PROVIDER_RESPONSE', 'PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'PAYMENT_CANCELED', 'WEBHOOK_RECEIVED', 'WEBHOOK_PROCESSED', 'REFUND_CREATED', 'REFUND_SUCCEEDED', 'REFUND_FAILED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'MERCHANT_WEBHOOK_QUEUED', 'MERCHANT_WEBHOOK_DELIVERED', 'MERCHANT_WEBHOOK_FAILED', 'BALANCE_UPDATED');

-- CreateEnum
CREATE TYPE "PaymentEventSource" AS ENUM ('API', 'RISK_ENGINE', 'GATEWAY', 'WEBHOOK', 'SYSTEM');

-- CreateEnum
CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'RETRYING');

-- CreateEnum
CREATE TYPE "EmailCategory" AS ENUM ('TRANSACTIONAL', 'SECURITY', 'ACCOUNT');

-- CreateEnum
CREATE TYPE "EmailRecipientType" AS ENUM ('MERCHANT', 'CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "RevenueLedgerEntryType" AS ENUM ('PAYMENT_FEE', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "RevenueLedgerStatus" AS ENUM ('PENDING', 'POSTED', 'REVERSED');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "SupportTicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateTable
CREATE TABLE "EarlyAccessRequest" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "companyName" TEXT,
    "role" TEXT NOT NULL,
    "industry" TEXT,
    "country" TEXT NOT NULL,
    "currentPaymentProvider" TEXT,
    "biggestPaymentChallenge" TEXT,
    "monthlyPaymentVolume" TEXT,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EarlyAccessRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlobalUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "country" "SupportedCountry" NOT NULL,
    "default_currency" "Currency" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "two_factor_secret" TEXT,
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "reset_token" TEXT,
    "reset_token_expiry" TIMESTAMP(3),
    "shardKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlobalUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_profiles_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT NOT NULL,
    "twoFactorVerified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_2fa_temp" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_2fa_temp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_2fa_setup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_2fa_setup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_ip_allowlist" (
    "id" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "addedBy" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_ip_allowlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "device_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "device_name" TEXT NOT NULL,
    "device_type" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "last_used_at" TIMESTAMP(3) NOT NULL,
    "is_trusted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "actor_devices" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "deviceType" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL,
    "isTrusted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "actor_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_actor_devices" (
    "id" TEXT NOT NULL,
    "paymentActorId" TEXT NOT NULL,
    "actorDeviceId" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_actor_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchants" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "business_name" TEXT NOT NULL,
    "business_country" "SupportedCountry" NOT NULL,
    "business_type" TEXT,
    "business_email" TEXT,
    "business_phone" TEXT,
    "limitedLive" BOOLEAN NOT NULL DEFAULT false,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspendedAt" TIMESTAMP(3),
    "suspendedReason" TEXT,
    "webhook_url_test" TEXT,
    "webhook_url_live" TEXT,
    "webhook_secret_test" TEXT,
    "webhook_secret_live" TEXT,
    "webhook_events" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "webhook_verified_test" BOOLEAN NOT NULL DEFAULT false,
    "webhook_verified_live" BOOLEAN NOT NULL DEFAULT false,
    "webhooksPaused" BOOLEAN NOT NULL DEFAULT false,
    "webhooksPausedAt" TIMESTAMP(3),
    "webhooksPausedBy" TEXT,
    "verification_token_test" TEXT,
    "verification_expires_at_test" TIMESTAMP(3),
    "verification_token_live" TEXT,
    "verification_expires_at_live" TIMESTAMP(3),
    "live_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "test_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "held_balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "live_currency" "Currency" NOT NULL DEFAULT 'EUR',
    "test_currency" "Currency" NOT NULL DEFAULT 'EUR',
    "kyc_status" "KYCStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "verifiedAt" TIMESTAMP(3),
    "tier" "MerchantTier" NOT NULL DEFAULT 'NEW',
    "previous_tier" "MerchantTier",
    "flagged_reason" TEXT,
    "flagged_by" TEXT,
    "flagged_at" TIMESTAMP(3),
    "payouts_held" BOOLEAN NOT NULL DEFAULT false,
    "payouts_held_at" TIMESTAMP(3),
    "payouts_held_by" TEXT,
    "payouts_held_reason" TEXT,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "auto_withdraw" BOOLEAN NOT NULL DEFAULT false,
    "withdraw_threshold" DECIMAL(18,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "merchants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantLimit" (
    "id" TEXT NOT NULL,
    "tier" "MerchantTier" NOT NULL,
    "maxAmount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MerchantLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchant_velocity_limits" (
    "id" TEXT NOT NULL,
    "tier" "MerchantTier" NOT NULL,
    "maxDailyVolume" DECIMAL(18,2) NOT NULL,
    "maxMonthlyVolume" DECIMAL(18,2) NOT NULL,
    "maxDailyCount" INTEGER NOT NULL,
    "maxMonthlyCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merchant_velocity_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_submissions" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "businessRegistrationNumber" TEXT NOT NULL,
    "businessType" TEXT NOT NULL,
    "businessAddress" TEXT NOT NULL,
    "ownerFirstName" TEXT NOT NULL,
    "ownerLastName" TEXT NOT NULL,
    "ownerEmail" TEXT NOT NULL,
    "ownerPhone" TEXT NOT NULL,
    "ownerDateOfBirth" TIMESTAMP(3) NOT NULL,
    "ownerIdNumber" TEXT NOT NULL,
    "documents" TEXT NOT NULL,
    "bankAccount" TEXT NOT NULL,
    "website" TEXT,
    "monthlyVolume" DOUBLE PRECISION,
    "averageTransactionSize" DOUBLE PRECISION,
    "businessDescription" TEXT NOT NULL,
    "status" "KYCSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kyc_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "merchant_documents" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "merchant_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_actors" (
    "id" TEXT NOT NULL,
    "device_fingerprint" TEXT,
    "ip_address" TEXT,
    "bank_account_hash" TEXT,
    "sender_name_hash" TEXT,
    "country" TEXT,
    "user_agent" TEXT,
    "total_paid" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "transaction_count" INTEGER NOT NULL DEFAULT 0,
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "risk_level" "RiskLevel" NOT NULL DEFAULT 'LOW',
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "block_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_actors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "linked_payment_actor_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_intents" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "payment_actor_id" TEXT,
    "merchant_customer_ref" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'EUR',
    "description" TEXT,
    "metadata" JSONB,
    "environment" "Environment" NOT NULL,
    "status" "PaymentIntentStatus" NOT NULL DEFAULT 'REQUIRES_CONFIRMATION',
    "payment_method" "PaymentMethod",
    "paymentType" "PaymentType" NOT NULL DEFAULT 'ONE_TIME',
    "subscription_id" TEXT,
    "stripe_payment_intent_id" TEXT,
    "stripe_client_secret" TEXT,
    "risk_snapshot" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "processing_started_at" TIMESTAMP(3),
    "captured_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMP(3),
    "is_initial_subscription_payment" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_subscriptions" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "payment_actor_id" TEXT,
    "customer_ref" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'EUR',
    "interval" "BillingInterval" NOT NULL,
    "environment" "Environment" NOT NULL,
    "stripe_customer_id" TEXT,
    "stripe_payment_method_id" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'INCOMPLETE',
    "billingAnchor" TIMESTAMP(3) NOT NULL,
    "nextBillingDate" TIMESTAMP(3) NOT NULL,
    "trialStartDate" TIMESTAMP(3),
    "trialEndDate" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "canceledAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "failedPaymentCount" INTEGER NOT NULL DEFAULT 0,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "lastRetryAt" TIMESTAMP(3),
    "nextRetryAt" TIMESTAMP(3),
    "metadata" JSONB,
    "pausedAt" TIMESTAMP(3),
    "pausedReason" TEXT,
    "pauseResumesAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_invoices" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "payment_intent_id" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'EUR',
    "dueDate" TIMESTAMP(3) NOT NULL,
    "paidAt" TIMESTAMP(3),
    "status" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "invoiceNumber" TEXT,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'EUR',
    "interval" "BillingInterval" NOT NULL,
    "environment" "Environment" NOT NULL,
    "setupFee" DECIMAL(18,2),
    "trialPeriodDays" INTEGER,
    "features" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB,
    "status" "SubscriptionPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "maxSubscribers" INTEGER,
    "maxAmount" DECIMAL(18,2),
    "webhook_url" TEXT,
    "webhookEvents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" TEXT NOT NULL,
    "payment_intent_id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "payment_actor_id" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "fee" DECIMAL(18,2) NOT NULL,
    "net_amount" DECIMAL(18,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'EUR',
    "refundedAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "original_amount" DECIMAL(18,2),
    "original_currency" "Currency",
    "exchange_rate" DECIMAL(10,6),
    "environment" "Environment" NOT NULL,
    "status" "TransactionStatus" NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL,
    "payment_type" "PaymentType" NOT NULL DEFAULT 'ONE_TIME',
    "card_last_4" TEXT,
    "card_brand" TEXT,
    "card_token" TEXT,
    "sender_bank_name" TEXT,
    "sender_account_masked" TEXT,
    "isFraud" BOOLEAN,
    "fraudLabeledAt" TIMESTAMP(3),
    "fraudLabeledBy" TEXT,
    "risk_score" INTEGER,
    "risk_level" "RiskLevel",
    "failure_reason" TEXT,
    "failure_code" TEXT,
    "metadata" JSONB,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "stripe_charge_id" TEXT,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" TEXT NOT NULL,
    "payment_intent_id" TEXT,
    "transaction_id" TEXT,
    "merchant_id" TEXT NOT NULL,
    "correlation_id" TEXT,
    "request_id" TEXT,
    "type" "PaymentEventType" NOT NULL,
    "source" "PaymentEventSource" NOT NULL,
    "status" TEXT,
    "message" TEXT,
    "provider" TEXT,
    "provider_request_id" TEXT,
    "provider_event_id" TEXT,
    "metadata" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MpesaPaymentContext" (
    "id" TEXT NOT NULL,
    "checkoutRequestId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "paymentActorId" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "riskScore" DOUBLE PRECISION NOT NULL,
    "riskRecommendation" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MpesaPaymentContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "environment" "Environment" NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "stripeRefundId" TEXT,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dispute" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "reason" TEXT NOT NULL,
    "environment" "Environment" NOT NULL,
    "status" "DisputeStatus" NOT NULL,
    "stripeDisputeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_scores" (
    "id" TEXT NOT NULL,
    "payment_intent_id" TEXT NOT NULL,
    "payment_actor_id" TEXT,
    "phase" "RiskPhase" NOT NULL,
    "context" JSONB,
    "score" INTEGER NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "amount_score" INTEGER NOT NULL,
    "velocity_score" INTEGER NOT NULL,
    "device_score" INTEGER NOT NULL,
    "ip_score" INTEGER NOT NULL,
    "location_score" INTEGER NOT NULL,
    "actor_history_score" INTEGER,
    "merchant_score" INTEGER,
    "rules_triggered" TEXT[],
    "signals" JSONB NOT NULL,
    "ip_address" TEXT,
    "country" TEXT,
    "device_fingerprint" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_scores_pkey" PRIMARY KEY ("id")
);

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
    "merchantScore" INTEGER,
    "rulesTriggered" TEXT[],
    "signals" JSONB NOT NULL,
    "ipAddress" TEXT,
    "country" TEXT,
    "deviceFingerprint" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_score_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_engine_configs" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "mode" TEXT NOT NULL DEFAULT 'heuristic',
    "thresholds" JSONB NOT NULL,
    "signals" JSONB NOT NULL,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "risk_engine_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhooks" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "environment" "Environment" NOT NULL,
    "status" "WebhookStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "succeeded_at" TIMESTAMP(3),
    "response" JSONB,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhooks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "environment" "ApiKeyEnvironment" NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "scopeId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "response" JSONB,
    "status_code" INTEGER,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balance_logs" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "balance_before" DECIMAL(18,2) NOT NULL,
    "balance_after" DECIMAL(18,2) NOT NULL,
    "environment" "Environment" NOT NULL,
    "reason" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "balance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" TEXT NOT NULL,
    "recipient_email" TEXT NOT NULL,
    "recipient_type" "EmailRecipientType" NOT NULL,
    "merchant_id" TEXT,
    "user_id" TEXT,
    "template" TEXT NOT NULL,
    "category" "EmailCategory" NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "provider_message_id" TEXT,
    "error_message" TEXT,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "htmlContent" TEXT,
    "textContent" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_metrics" (
    "id" TEXT NOT NULL,
    "errorRate5xx" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errorRate4xx" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgLatencyMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "p95LatencyMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "requestsPerMinute" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "environment" "Environment",
    "merchant_id" TEXT,
    "user_id" TEXT,
    "actor" TEXT NOT NULL,
    "actorType" TEXT,
    "action" TEXT NOT NULL,
    "resource" TEXT,
    "resource_id" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revenue_ledger_entries" (
    "id" TEXT NOT NULL,
    "merchant_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "payment_intent_id" TEXT,
    "environment" "Environment" NOT NULL,
    "currency" "Currency" NOT NULL,
    "gross_amount" DECIMAL(18,2) NOT NULL,
    "fee_amount" DECIMAL(18,2) NOT NULL,
    "net_amount" DECIMAL(18,2) NOT NULL,
    "entry_type" "RevenueLedgerEntryType" NOT NULL,
    "status" "RevenueLedgerStatus" NOT NULL DEFAULT 'POSTED',
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalized_at" TIMESTAMP(3),
    "metadata" JSONB,

    CONSTRAINT "revenue_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "merchantId" TEXT,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "priority" "SupportTicketPriority" NOT NULL DEFAULT 'NORMAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EarlyAccessRequest_email_idx" ON "EarlyAccessRequest"("email");

-- CreateIndex
CREATE INDEX "EarlyAccessRequest_country_idx" ON "EarlyAccessRequest"("country");

-- CreateIndex
CREATE INDEX "EarlyAccessRequest_industry_idx" ON "EarlyAccessRequest"("industry");

-- CreateIndex
CREATE UNIQUE INDEX "GlobalUser_email_key" ON "GlobalUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "admin_profiles_userId_key" ON "admin_profiles"("userId");

-- CreateIndex
CREATE INDEX "admin_role_history_admin_user_id_idx" ON "admin_role_history"("admin_user_id");

-- CreateIndex
CREATE INDEX "admin_role_history_changed_by_idx" ON "admin_role_history"("changed_by");

-- CreateIndex
CREATE INDEX "admin_role_history_createdAt_idx" ON "admin_role_history"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_sessionToken_key" ON "admin_sessions"("sessionToken");

-- CreateIndex
CREATE INDEX "admin_sessions_userId_idx" ON "admin_sessions"("userId");

-- CreateIndex
CREATE INDEX "admin_sessions_expiresAt_idx" ON "admin_sessions"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_2fa_temp_token_key" ON "admin_2fa_temp"("token");

-- CreateIndex
CREATE INDEX "admin_2fa_temp_userId_idx" ON "admin_2fa_temp"("userId");

-- CreateIndex
CREATE INDEX "admin_2fa_temp_expiresAt_idx" ON "admin_2fa_temp"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_2fa_setup_userId_key" ON "admin_2fa_setup"("userId");

-- CreateIndex
CREATE INDEX "admin_2fa_setup_expiresAt_idx" ON "admin_2fa_setup"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "admin_ip_allowlist_ipAddress_key" ON "admin_ip_allowlist"("ipAddress");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_key" ON "sessions"("refresh_token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_device_id_idx" ON "sessions"("device_id");

-- CreateIndex
CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_user_id_fingerprint_key" ON "devices"("user_id", "fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "actor_devices_fingerprint_key" ON "actor_devices"("fingerprint");

-- CreateIndex
CREATE INDEX "payment_actor_devices_actorDeviceId_idx" ON "payment_actor_devices"("actorDeviceId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_actor_devices_paymentActorId_actorDeviceId_key" ON "payment_actor_devices"("paymentActorId", "actorDeviceId");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_key" ON "password_resets"("token");

-- CreateIndex
CREATE INDEX "password_resets_user_id_idx" ON "password_resets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "merchants_user_id_key" ON "merchants"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "MerchantLimit_tier_key" ON "MerchantLimit"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "merchant_velocity_limits_tier_key" ON "merchant_velocity_limits"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "merchant_documents_url_key" ON "merchant_documents"("url");

-- CreateIndex
CREATE INDEX "merchant_documents_merchant_id_idx" ON "merchant_documents"("merchant_id");

-- CreateIndex
CREATE INDEX "payment_actors_bank_account_hash_idx" ON "payment_actors"("bank_account_hash");

-- CreateIndex
CREATE INDEX "payment_actors_sender_name_hash_idx" ON "payment_actors"("sender_name_hash");

-- CreateIndex
CREATE INDEX "payment_actors_device_fingerprint_idx" ON "payment_actors"("device_fingerprint");

-- CreateIndex
CREATE INDEX "payment_actors_ip_address_idx" ON "payment_actors"("ip_address");

-- CreateIndex
CREATE INDEX "payment_actors_risk_level_idx" ON "payment_actors"("risk_level");

-- CreateIndex
CREATE UNIQUE INDEX "customers_user_id_key" ON "customers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "customers_linked_payment_actor_id_key" ON "customers"("linked_payment_actor_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_intents_stripe_payment_intent_id_key" ON "payment_intents"("stripe_payment_intent_id");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_id_status_created_at_idx" ON "payment_intents"("merchant_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_id_environment_idx" ON "payment_intents"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_id_idx" ON "payment_intents"("merchant_id");

-- CreateIndex
CREATE INDEX "payment_intents_payment_actor_id_idx" ON "payment_intents"("payment_actor_id");

-- CreateIndex
CREATE INDEX "payment_intents_merchant_customer_ref_idx" ON "payment_intents"("merchant_customer_ref");

-- CreateIndex
CREATE INDEX "payment_intents_status_idx" ON "payment_intents"("status");

-- CreateIndex
CREATE INDEX "payment_intents_created_at_idx" ON "payment_intents"("created_at");

-- CreateIndex
CREATE INDEX "payment_intents_subscription_id_idx" ON "payment_intents"("subscription_id");

-- CreateIndex
CREATE INDEX "customer_subscriptions_merchant_id_status_idx" ON "customer_subscriptions"("merchant_id", "status");

-- CreateIndex
CREATE INDEX "customer_subscriptions_merchant_id_environment_idx" ON "customer_subscriptions"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "customer_subscriptions_nextBillingDate_idx" ON "customer_subscriptions"("nextBillingDate");

-- CreateIndex
CREATE INDEX "customer_subscriptions_payment_actor_id_idx" ON "customer_subscriptions"("payment_actor_id");

-- CreateIndex
CREATE INDEX "customer_subscriptions_plan_id_idx" ON "customer_subscriptions"("plan_id");

-- CreateIndex
CREATE INDEX "customer_subscriptions_merchant_id_nextBillingDate_status_idx" ON "customer_subscriptions"("merchant_id", "nextBillingDate", "status");

-- CreateIndex
CREATE INDEX "customer_subscriptions_status_nextRetryAt_idx" ON "customer_subscriptions"("status", "nextRetryAt");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_invoices_payment_intent_id_key" ON "subscription_invoices"("payment_intent_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_invoices_invoiceNumber_key" ON "subscription_invoices"("invoiceNumber");

-- CreateIndex
CREATE INDEX "subscription_invoices_subscriptionId_status_idx" ON "subscription_invoices"("subscriptionId", "status");

-- CreateIndex
CREATE INDEX "subscription_invoices_dueDate_idx" ON "subscription_invoices"("dueDate");

-- CreateIndex
CREATE INDEX "subscription_invoices_payment_intent_id_idx" ON "subscription_invoices"("payment_intent_id");

-- CreateIndex
CREATE INDEX "subscription_plans_merchant_id_status_idx" ON "subscription_plans"("merchant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_payment_intent_id_key" ON "transactions"("payment_intent_id");

-- CreateIndex
CREATE INDEX "transactions_merchant_id_environment_idx" ON "transactions"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "transactions_merchant_id_created_at_idx" ON "transactions"("merchant_id", "created_at");

-- CreateIndex
CREATE INDEX "transactions_merchant_id_idx" ON "transactions"("merchant_id");

-- CreateIndex
CREATE INDEX "transactions_payment_actor_id_idx" ON "transactions"("payment_actor_id");

-- CreateIndex
CREATE INDEX "transactions_status_idx" ON "transactions"("status");

-- CreateIndex
CREATE INDEX "transactions_created_at_idx" ON "transactions"("created_at");

-- CreateIndex
CREATE INDEX "payment_events_payment_intent_id_occurred_at_idx" ON "payment_events"("payment_intent_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_transaction_id_occurred_at_idx" ON "payment_events"("transaction_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_correlation_id_occurred_at_idx" ON "payment_events"("correlation_id", "occurred_at");

-- CreateIndex
CREATE INDEX "payment_events_merchant_id_occurred_at_idx" ON "payment_events"("merchant_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "MpesaPaymentContext_checkoutRequestId_key" ON "MpesaPaymentContext"("checkoutRequestId");

-- CreateIndex
CREATE INDEX "MpesaPaymentContext_paymentActorId_idx" ON "MpesaPaymentContext"("paymentActorId");

-- CreateIndex
CREATE UNIQUE INDEX "MpesaPaymentContext_checkoutRequestId_merchantId_key" ON "MpesaPaymentContext"("checkoutRequestId", "merchantId");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_stripeRefundId_key" ON "refunds"("stripeRefundId");

-- CreateIndex
CREATE INDEX "refunds_merchant_id_environment_idx" ON "refunds"("merchant_id", "environment");

-- CreateIndex
CREATE INDEX "refunds_transaction_id_idx" ON "refunds"("transaction_id");

-- CreateIndex
CREATE INDEX "refunds_merchant_id_idx" ON "refunds"("merchant_id");

-- CreateIndex
CREATE UNIQUE INDEX "Dispute_stripeDisputeId_key" ON "Dispute"("stripeDisputeId");

-- CreateIndex
CREATE INDEX "Dispute_merchantId_environment_idx" ON "Dispute"("merchantId", "environment");

-- CreateIndex
CREATE INDEX "Dispute_transactionId_idx" ON "Dispute"("transactionId");

-- CreateIndex
CREATE INDEX "Dispute_merchantId_idx" ON "Dispute"("merchantId");

-- CreateIndex
CREATE UNIQUE INDEX "risk_scores_payment_intent_id_key" ON "risk_scores"("payment_intent_id");

-- CreateIndex
CREATE INDEX "risk_scores_payment_actor_id_created_at_idx" ON "risk_scores"("payment_actor_id", "created_at");

-- CreateIndex
CREATE INDEX "risk_scores_payment_actor_id_idx" ON "risk_scores"("payment_actor_id");

-- CreateIndex
CREATE INDEX "risk_scores_score_idx" ON "risk_scores"("score");

-- CreateIndex
CREATE INDEX "risk_score_history_payment_intent_id_idx" ON "risk_score_history"("payment_intent_id");

-- CreateIndex
CREATE INDEX "risk_score_history_payment_actor_id_idx" ON "risk_score_history"("payment_actor_id");

-- CreateIndex
CREATE INDEX "risk_score_history_score_idx" ON "risk_score_history"("score");

-- CreateIndex
CREATE INDEX "webhooks_merchant_id_idx" ON "webhooks"("merchant_id");

-- CreateIndex
CREATE INDEX "webhooks_status_idx" ON "webhooks"("status");

-- CreateIndex
CREATE INDEX "webhooks_next_retry_at_idx" ON "webhooks"("next_retry_at");

-- CreateIndex
CREATE INDEX "ApiKey_keyHash_idx" ON "ApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "ApiKey_merchantId_idx" ON "ApiKey"("merchantId");

-- CreateIndex
CREATE INDEX "idempotency_keys_scopeId_idx" ON "idempotency_keys"("scopeId");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_key_scopeId_key" ON "idempotency_keys"("key", "scopeId");

-- CreateIndex
CREATE INDEX "balance_logs_merchant_id_idx" ON "balance_logs"("merchant_id");

-- CreateIndex
CREATE INDEX "balance_logs_created_at_idx" ON "balance_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");

-- CreateIndex
CREATE INDEX "system_settings_key_idx" ON "system_settings"("key");

-- CreateIndex
CREATE UNIQUE INDEX "email_logs_idempotency_key_key" ON "email_logs"("idempotency_key");

-- CreateIndex
CREATE INDEX "email_logs_merchant_id_created_at_idx" ON "email_logs"("merchant_id", "created_at");

-- CreateIndex
CREATE INDEX "email_logs_user_id_created_at_idx" ON "email_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "email_logs_status_next_retry_at_idx" ON "email_logs"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "email_logs_recipient_email_idx" ON "email_logs"("recipient_email");

-- CreateIndex
CREATE INDEX "api_metrics_createdAt_idx" ON "api_metrics"("createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_merchant_id_idx" ON "audit_logs"("merchant_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_merchant_id_environment_created_at_idx" ON "audit_logs"("merchant_id", "environment", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_environment_created_at_idx" ON "audit_logs"("user_id", "environment", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "revenue_ledger_entries_idempotency_key_key" ON "revenue_ledger_entries"("idempotency_key");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_merchant_id_created_at_idx" ON "revenue_ledger_entries"("merchant_id", "created_at");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_transaction_id_idx" ON "revenue_ledger_entries"("transaction_id");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_payment_intent_id_idx" ON "revenue_ledger_entries"("payment_intent_id");

-- CreateIndex
CREATE INDEX "revenue_ledger_entries_environment_created_at_idx" ON "revenue_ledger_entries"("environment", "created_at");

-- CreateIndex
CREATE INDEX "SupportTicket_userId_idx" ON "SupportTicket"("userId");

-- CreateIndex
CREATE INDEX "SupportTicket_merchantId_idx" ON "SupportTicket"("merchantId");

-- CreateIndex
CREATE INDEX "SupportTicket_status_idx" ON "SupportTicket"("status");

-- CreateIndex
CREATE INDEX "SupportTicket_createdAt_idx" ON "SupportTicket"("createdAt");

-- AddForeignKey
ALTER TABLE "admin_profiles" ADD CONSTRAINT "admin_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_2fa_temp" ADD CONSTRAINT "admin_2fa_temp_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_2fa_setup" ADD CONSTRAINT "admin_2fa_setup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "GlobalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_actor_devices" ADD CONSTRAINT "payment_actor_devices_paymentActorId_fkey" FOREIGN KEY ("paymentActorId") REFERENCES "payment_actors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_actor_devices" ADD CONSTRAINT "payment_actor_devices_actorDeviceId_fkey" FOREIGN KEY ("actorDeviceId") REFERENCES "actor_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchants" ADD CONSTRAINT "merchants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_submissions" ADD CONSTRAINT "kyc_submissions_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "merchant_documents" ADD CONSTRAINT "merchant_documents_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_payment_actor_id_fkey" FOREIGN KEY ("payment_actor_id") REFERENCES "payment_actors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "customer_subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_subscriptions" ADD CONSTRAINT "customer_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_subscriptions" ADD CONSTRAINT "customer_subscriptions_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_subscriptions" ADD CONSTRAINT "customer_subscriptions_payment_actor_id_fkey" FOREIGN KEY ("payment_actor_id") REFERENCES "payment_actors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "customer_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "subscription_invoices_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispute" ADD CONSTRAINT "Dispute_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_scores" ADD CONSTRAINT "risk_scores_payment_intent_id_fkey" FOREIGN KEY ("payment_intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_scores" ADD CONSTRAINT "risk_scores_payment_actor_id_fkey" FOREIGN KEY ("payment_actor_id") REFERENCES "payment_actors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhooks" ADD CONSTRAINT "webhooks_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhooks" ADD CONSTRAINT "webhooks_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balance_logs" ADD CONSTRAINT "balance_logs_merchant_id_fkey" FOREIGN KEY ("merchant_id") REFERENCES "merchants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
