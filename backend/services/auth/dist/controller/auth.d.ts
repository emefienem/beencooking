import { Router } from "express";
import { KafkaProducer } from "../kafka/producer";
import { RedisClient } from "@shared/database/redis";
import { ShardRouter } from "@shared/database/shard-router";
export declare class AuthController {
    private kafkaProducer;
    private redisClient;
    private shardRouter;
    router: Router;
    private authService;
    constructor(kafkaProducer: KafkaProducer, redisClient: RedisClient, shardRouter: ShardRouter);
    private initializeRoutes;
    private enterDemo;
    private register;
    private login;
    private logout;
    private refresh;
    private requestPasswordReset;
    private confirmPasswordReset;
    private setup2FA;
    private enable2FA;
    private disable2FA;
}
