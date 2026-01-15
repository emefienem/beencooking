"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalPrisma = void 0;
// backend/shared/src/database/global-prisma.ts
const prisma_1 = require("@shared/generated/prisma");
exports.GlobalPrisma = new prisma_1.PrismaClient({
    datasources: {
        db: {
            url: process.env.DEFAULT_DATABASE_URL,
        },
    },
    log: ["error", "warn"],
});
