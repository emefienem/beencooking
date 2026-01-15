import { Request, Response, NextFunction } from "express";
import { RedisClient } from "../../../../shared/src/database/redis";
export declare function distributedLock(redisClient: RedisClient): (req: Request, res: Response, next: NextFunction) => Promise<void | Response<any, Record<string, any>>>;
