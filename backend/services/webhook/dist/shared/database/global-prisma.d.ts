import { PrismaClient } from "../generated/prisma";
export declare const GlobalPrisma: PrismaClient<{
    datasources: {
        db: {
            url: string | undefined;
        };
    };
    log: ("warn" | "error")[];
}, "warn" | "error", import("../generated/prisma/runtime/library").DefaultArgs>;
//# sourceMappingURL=global-prisma.d.ts.map