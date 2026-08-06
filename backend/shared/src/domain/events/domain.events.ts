// backend/shared/src/domain/events/domain.events.ts
import { createClient, RedisClientType } from "redis";
import { Logger } from "../../logger/logger";

type Handler = (payload: any) => Promise<void>;

const CHANNEL_PREFIX = "domain-events:";

export class DomainEvents {
  private static handlers: Record<string, Handler[]> = {};
  private static publisher: RedisClientType | null = null;
  private static subscriber: RedisClientType | null = null;
  private static connectPromise: Promise<void> | null = null;
  private static subscribedChannels = new Set<string>();

  private static ensureConnected(): Promise<void> {
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = (async () => {
      const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

      this.publisher = createClient({ url: redisUrl });
      this.subscriber = this.publisher.duplicate();

      this.publisher.on("error", (err) =>
        Logger.error("DomainEvents publisher connection error", {
          error: err.message,
        }),
      );
      this.subscriber.on("error", (err) =>
        Logger.error("DomainEvents subscriber connection error", {
          error: err.message,
        }),
      );

      await Promise.all([this.publisher.connect(), this.subscriber.connect()]);

      Logger.info("DomainEvents connected to Redis pub/sub");
    })();

    return this.connectPromise;
  }

  static on(event: string, handler: Handler): void {
    if (!this.handlers[event]) {
      this.handlers[event] = [];
    }
    this.handlers[event].push(handler);

    this.ensureConnected()
      .then(() => this.subscribeToChannelOnce(event))
      .catch((err) =>
        Logger.error("DomainEvents failed to establish subscription", {
          event,
          error: err.message,
        }),
      );
  }

  private static async subscribeToChannelOnce(event: string): Promise<void> {
    if (this.subscribedChannels.has(event)) return; // avoid duplicate SUBSCRIBE if .on() called twice for the same event
    this.subscribedChannels.add(event);

    await this.subscriber!.subscribe(CHANNEL_PREFIX + event, (message) => {
      this.dispatchLocal(event, this.safeParse(message));
    });
  }
  static async emit(event: string, payload: any): Promise<void> {
    try {
      await this.ensureConnected();
      await this.publisher!.publish(
        CHANNEL_PREFIX + event,
        JSON.stringify(payload),
      );
    } catch (err: any) {
      Logger.error("Failed to publish domain event", {
        event,
        error: err.message,
      });
    }
  }

  private static async dispatchLocal(
    event: string,
    payload: any,
  ): Promise<void> {
    const eventHandlers = this.handlers[event] || [];
    await Promise.all(
      eventHandlers.map((handler) =>
        handler(payload).catch((error: any) => {
          Logger.error(`Error in event handler for ${event}`, {
            error: error.message,
          });
        }),
      ),
    );
  }

  private static safeParse(raw: string): any {
    try {
      return JSON.parse(raw);
    } catch {
      Logger.error("Failed to parse domain event payload", { raw });
      return null;
    }
  }

  static clear(): void {
    this.handlers = {};
  }

  /** Call on graceful shutdown. */
  static async disconnect(): Promise<void> {
    await Promise.all([
      this.publisher?.quit().catch(() => {}),
      this.subscriber?.quit().catch(() => {}),
    ]);
    this.publisher = null;
    this.subscriber = null;
    this.connectPromise = null;
    this.subscribedChannels.clear();
  }
}
