// backend/services/auth/src/types/auth.types.ts
import { SupportedCountry } from "@shared/domain/country/country.config";
import { UserRole } from "@shared/generated/prisma";

export interface AuthEvent {
  id: string;
  type: string;
  timestamp: string;
  version: string;
  source: string;
  correlation_id: string;
  data: any;
  metadata?: any;
}

export interface RegisterInput {
  email: string;
  password: string;
  role: UserRole;
  country: SupportedCountry;
  businessName?: string;
  // businessEmail?: string;
  firstName?: string;
  lastName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  twoFactorCode?: string;
  deviceFingerprint?: string;
  deviceName?: string;
  deviceType?: "mobile" | "tablet" | "desktop";
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  isDemo?: boolean;
  demoExpiresAt?: string;
}
