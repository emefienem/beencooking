// backend/shared/src/database/global-prisma.ts
import { PrismaClient } from "@shared/generated/prisma";

export const GlobalPrisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DEFAULT_DATABASE_URL,
    },
  },
  log: ["error", "warn"],
});
