import { NextFunction, Request, Response } from "express";
import { CorsOptions } from "cors";
export declare const corsOptions: CorsOptions;
export declare const helmetConfig: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, next: (err?: unknown) => void) => void;
export declare function maskCardNumber(cardNumber: string): string;
export declare function validateCardNumber(cardNumber: string): boolean;
export declare function sanitizeCardData(data: any): any;
export declare function preventCardLogging(req: Request, res: Response, next: NextFunction): void;
export declare function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void;
export declare function requestTracing(req: Request, res: Response, next: NextFunction): void;
//# sourceMappingURL=security.middleware.d.ts.map