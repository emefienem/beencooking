"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrismaShard = getPrismaShard;
// backend/shared/src/database/prisma-shard.ts
const prisma_1 = require("../generated/prisma");
const shardClients = new Map();
function getPrismaShard(shardIndex, databaseUrl) {
    if (!shardClients.has(shardIndex)) {
        const client = new prisma_1.PrismaClient({
            datasources: {
                db: { url: databaseUrl },
            },
            log: ["error", "warn"],
        });
        shardClients.set(shardIndex, client);
    }
    return shardClients.get(shardIndex);
}
