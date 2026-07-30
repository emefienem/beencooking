// backend/shared/prisma/seed.ts

import { PrismaClient } from "../src/generated/prisma";
import { ShardRouter } from "../src/database/shard-router";

async function seedDatabase(db: PrismaClient, name: string) {
  console.log(`Seeding ${name}...`);

  await db.merchantLimit.createMany({
    data: [
      { tier: "NEW", maxAmount: 5000 },
      { tier: "VERIFIED", maxAmount: 50000 },
      { tier: "ENTERPRISE", maxAmount: 999999999999.99 },
      { tier: "RESTRICTED", maxAmount: 500 },
    ],
    skipDuplicates: true,
  });

  console.log(`${name}: Merchant limits seeded`);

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

  console.log(`${name}: Velocity limits seeded`);

  const limitsCount = await db.merchantLimit.count();
  const velocityCount = await db.merchantVelocityLimit.count();

  console.log(`${name} verification:`, {
    merchantLimits: limitsCount,
    velocityLimits: velocityCount,
  });
}

async function seed() {
  const shardRouter = new ShardRouter();

  try {
    console.log("Starting database seed...");

    const shardCount = shardRouter.getShardCount();

    // Single database mode
    if (shardCount === 1) {
      await seedDatabase(shardRouter.getDefaultClient(), "default database");
    }
    // Sharded mode
    else {
      for (let i = 0; i < shardCount; i++) {
        const db = shardRouter.getShardClient(i);

        if (!db) {
          console.warn(`Shard ${i} not found. Skipping...`);
          continue;
        }

        try {
          await seedDatabase(db, `shard ${i}`);
        } catch (err: any) {
          console.error(`Failed seeding shard ${i}:`, err.message);
        }
      }
    }

    console.log("🎉 Database seeding completed successfully");
  } catch (err: any) {
    console.error("Database seeding failed:", err);
    process.exit(1);
  } finally {
    await shardRouter.disconnectAll();
  }
}

seed();
