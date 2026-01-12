// backend/shared/src/database/prisma-shard.ts
import { PrismaClient } from "../generated/prisma";

const shardClients = new Map<number, PrismaClient>();

export function getPrismaShard(
  shardIndex: number,
  databaseUrl: string
): PrismaClient {
  if (!shardClients.has(shardIndex)) {
    const client = new PrismaClient({
      datasources: {
        db: { url: databaseUrl },
      },
      log: ["error", "warn"],
    });

    shardClients.set(shardIndex, client);
  }

  return shardClients.get(shardIndex)!;
}
