// backend/shared/src/logger/audit.ts
import { Logger } from "./logger";
import { PrismaClient } from "../generated/prisma";
const prisma = new PrismaClient();

export class AuditService {
  static async log(params: {
    userId?: string;
    action: string;
    resource?: string;
    resourceId?: string;
    ipAddress?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
  }) {
    try {
      // write to database
      await prisma.auditLog.create({
        data: {
          userId: params.userId,
          action: params.action,
          resource: params.resource,
          resourceId: params.resourceId,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
          metadata: params.metadata ?? {},
        },
      });

      // also log via Winston
      Logger.audit(params.action, {
        userId: params.userId,
        resource: params.resource,
        resourceId: params.resourceId,
      });
    } catch (err) {
      // audit must never crash your app
      Logger.error("Failed to write audit log", err, {
        action: params.action,
      });
    }
  }
}

// backend/shared/src/logger/audit.ts
// import { ShardRouter } from "@shared/database/shard-router";
// import { Logger } from "./logger";

// export class AuditService {
//   constructor(private shardRouter: ShardRouter) {}

//     async log(params: {
//     userId?: string;
//     action: string;
//     resource?: string;
//     resourceId?: string;
//     ipAddress?: string;
//     userAgent?: string;
//     metadata?: Record<string, any>;
//   }) {
//     const shardKey =
//       params.userId ||
//       params.resourceId ||
//       "GLOBAL_AUDIT";

//     try {
//       await this.shardRouter.executeOnShard(shardKey, async (db) => {
//         await db.auditLog.create({
//           data: {
//             userId: params.userId,
//             action: params.action,
//             resource: params.resource,
//             resourceId: params.resourceId,
//             ipAddress: params.ipAddress,
//             userAgent: params.userAgent,
//             metadata: params.metadata ?? {},
//           },
//         });
//       });

//       Logger.audit(params.action, {
//         userId: params.userId,
//         resource: params.resource,
//         resourceId: params.resourceId,
//       });
//     } catch (err) {
//       // Audit logging must NEVER break core flows
//       Logger.error("Failed to write audit log", {
//         error: err,
//         action: params.action,
//       });
//     }
//   }
// }
