import { ShardRouter } from "@shared/database/shard-router";

export class DocumentService {
  constructor(private shardRouter: ShardRouter) {}

  async recordUpload(
    userId: string,
    merchantId: string,
    url: string,
    purpose: "identity" | "proof_of_address" | "business_registration",
  ) {
    return this.shardRouter.executeScoped(userId, (db) =>
      db.merchantDocument.create({ data: { merchantId, url, purpose } }),
    );
  }
}
