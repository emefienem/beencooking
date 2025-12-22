// backend/shared/src/domain/environment/merchant.mode.ts
export enum MerchantMode {
  TEST = "TEST", // simulated payments, test keys only
  LIMITED = "LIMITED", // real payments, limited volume (optional soft launch)
  LIVE = "LIVE", // full live processing, no limits
  SUSPENDED = "SUSPENDED", // account suspended, no processing
}
