import { NextFunction, Request, Response } from "express";
import { RedisClient } from "@shared/database/redis";
import { AdminPermissions } from "../types/admin.types";
export declare const createAdminAuthMiddleware: (redis: RedisClient) => (req: Request, res: Response, next: NextFunction) => Promise<Response<any, Record<string, any>> | undefined>;
export declare const createRequirePermission: (redis: RedisClient) => (permission: keyof AdminPermissions) => (req: Request, res: Response, next: NextFunction) => Promise<Response<any, Record<string, any>> | undefined>;
