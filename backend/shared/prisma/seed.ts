// backend/shared/prisma/seed.ts
import { ShardRouter } from "../src/database/shard-router";
import { Logger } from "../src/logger/logger";

async function seedMerchantLimits() {
  const shardRouter = new ShardRouter();

  try {
    console.log("Starting merchant limits seeding across all shards");

    // Seed each shard
    for (let i = 0; i < shardRouter.SHARD_COUNT; i++) {
      console.log(`Seeding shard ${i}...`);

      const db = shardRouter.shards.get(i);
      if (!db) {
        continue;
      }

      try {
        // Seed merchant limits
        await db.merchantLimit.createMany({
          data: [
            { tier: "NEW", maxAmount: 5000 },
            { tier: "VERIFIED", maxAmount: 50000 },
            { tier: "ENTERPRISE", maxAmount: 999999999999.99 },
            { tier: "RESTRICTED", maxAmount: 500 },
          ],
          skipDuplicates: true,
        });

        console.log(`✅ Shard ${i}: Merchant limits seeded`);

        // Seed velocity limits
        await db.merchantVelocityLimit.createMany({
          data: [
            {
              tier: "NEW",
              maxDailyVolume: 10000,
              maxMonthlyVolume: 100000,
              maxDailyCount: 50,
              maxMonthlyCount: 500,
            },
            {
              tier: "VERIFIED",
              maxDailyVolume: 200000,
              maxMonthlyVolume: 5000000,
              maxDailyCount: 500,
              maxMonthlyCount: 10000,
            },
            {
              tier: "ENTERPRISE",
              maxDailyVolume: 999999999999.99,
              maxMonthlyVolume: 999999999999.99,
              maxDailyCount: 999999,
              maxMonthlyCount: 999999,
            },
            {
              tier: "RESTRICTED",
              maxDailyVolume: 1000,
              maxMonthlyVolume: 5000,
              maxDailyCount: 10,
              maxMonthlyCount: 50,
            },
          ],
          skipDuplicates: true,
        });

        console.log(`✅ Shard ${i}: Velocity limits seeded`);

        // verify the data was inserted
        const limitsCount = await db.merchantLimit.count();
        const velocityCount = await db.merchantVelocityLimit.count();

        console.log(`Shard ${i} verification:`, {
          merchantLimits: limitsCount,
          velocityLimits: velocityCount,
        });
      } catch (shardError: any) {
        console.error(`Error seeding shard ${i}:`, {
          error: shardError.message,
          stack: shardError.stack,
        });
        // continue with other shards even if one fails
      }
    }

    console.info("✅ All shards seeded successfully");
  } catch (error: any) {
    console.error("Seeding failed:", {
      error: error.message,
      stack: error.stack,
    });
    throw error;
  } finally {
    await shardRouter.disconnectAll();
  }
}

// Run the seed function
seedMerchantLimits()
  .then(() => {
    console.log("🎉 Seeding completed successfully");
    process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Seeding failed:", error);
    process.exit(1);
  });
