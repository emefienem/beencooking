// backend/shared/src/types/global.d.ts
import { PrismaClient } from "../../generated/prisma";

declare global {
  var prisma: PrismaClient | undefined;
}
