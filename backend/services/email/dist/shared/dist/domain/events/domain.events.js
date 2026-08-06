"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DomainEvents = void 0;
// backend/shared/src/domain/events/domain.events.ts
const redis_1 = require("redis");
const logger_1 = require("../../logger/logger");
const CHANNEL_PREFIX = "domain-events:";
class DomainEvents {
    static ensureConnected() {
        if (this.connectPromise)
            return this.connectPromise;
        this.connectPromise = (async () => {
            const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
            this.publisher = (0, redis_1.createClient)({ url: redisUrl });
            this.subscriber = this.publisher.duplicate();
            this.publisher.on("error", (err) => logger_1.Logger.error("DomainEvents publisher connection error", {
                error: err.message,
            }));
            this.subscriber.on("error", (err) => logger_1.Logger.error("DomainEvents subscriber connection error", {
                error: err.message,
            }));
            await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
            logger_1.Logger.info("DomainEvents connected to Redis pub/sub");
        })();
        return this.connectPromise;
    }
    static on(event, handler) {
        if (!this.handlers[event]) {
            this.handlers[event] = [];
        }
        this.handlers[event].push(handler);
        this.ensureConnected()
            .then(() => this.subscribeToChannelOnce(event))
            .catch((err) => logger_1.Logger.error("DomainEvents failed to establish subscription", {
            event,
            error: err.message,
        }));
    }
    static async subscribeToChannelOnce(event) {
        if (this.subscribedChannels.has(event))
            return; // avoid duplicate SUBSCRIBE if .on() called twice for the same event
        this.subscribedChannels.add(event);
        await this.subscriber.subscribe(CHANNEL_PREFIX + event, (message) => {
            this.dispatchLocal(event, this.safeParse(message));
        });
    }
    static async emit(event, payload) {
        try {
            await this.ensureConnected();
            await this.publisher.publish(CHANNEL_PREFIX + event, JSON.stringify(payload));
        }
        catch (err) {
            logger_1.Logger.error("Failed to publish domain event", {
                event,
                error: err.message,
            });
        }
    }
    static async dispatchLocal(event, payload) {
        const eventHandlers = this.handlers[event] || [];
        await Promise.all(eventHandlers.map((handler) => handler(payload).catch((error) => {
            logger_1.Logger.error(`Error in event handler for ${event}`, {
                error: error.message,
            });
        })));
    }
    static safeParse(raw) {
        try {
            return JSON.parse(raw);
        }
        catch {
            logger_1.Logger.error("Failed to parse domain event payload", { raw });
            return null;
        }
    }
    static clear() {
        this.handlers = {};
    }
    /** Call on graceful shutdown. */
    static async disconnect() {
        await Promise.all([
            this.publisher?.quit().catch(() => { }),
            this.subscriber?.quit().catch(() => { }),
        ]);
        this.publisher = null;
        this.subscriber = null;
        this.connectPromise = null;
        this.subscribedChannels.clear();
    }
}
exports.DomainEvents = DomainEvents;
DomainEvents.handlers = {};
DomainEvents.publisher = null;
DomainEvents.subscriber = null;
DomainEvents.connectPromise = null;
DomainEvents.subscribedChannels = new Set();
