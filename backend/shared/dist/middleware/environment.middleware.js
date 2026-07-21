"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.environmentRouteMiddleware = environmentRouteMiddleware;
const prisma_1 = require("../generated/prisma");
// export function environmentRouteMiddleware(
//   req: Request,
//   res: Response,
//   next: NextFunction
// ) {
//   // const pathEnv = extractEnvironmentFromPath(req.path);
//   // if (!pathEnv) {
//   //   return res.status(400).json({
//   //     error: "Invalid endpoint",
//   //     message: "Use /v1/test/* or /v1/live/* endpoints",
//   //   });
//   // }
//   // only validate environment for merchants using API keys
//   if (req.environment) {
//     req.pathEnvironment =
//       req.environment === ApiKeyEnvironment.TEST
//         ? "test"
//         : "live";
//     return next();
//   }
//   next();
// }
// function extractEnvironmentFromPath(path: string): "test" | "live" | null {
//   if (path.startsWith("/v1/test/")) return "test";
//   if (path.startsWith("/v1/live/")) return "live";
//   return null;
// }
function environmentRouteMiddleware(req, res, next) {
    if (req.environment) {
        req.pathEnvironment =
            req.environment === prisma_1.ApiKeyEnvironment.TEST ? "test" : "live";
    }
    next();
}
