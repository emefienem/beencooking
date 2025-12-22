// backend/shared/src/domain/events/domain.events.ts

type Handler = (payload: any) => Promise<void>;

/**
 * DOMAIN EVENT BUS
 * Decouples services via events
 */
export class DomainEvents {
  private static handlers: Record<string, Handler[]> = {};

  /** register event handler*/
  static on(event: string, handler: Handler): void {
    if (!this.handlers[event]) {
      this.handlers[event] = [];
    }
    this.handlers[event].push(handler);
  }

  /** emit domain event */
  static async emit(event: string, payload: any): Promise<void> {
    const eventHandlers = this.handlers[event] || [];

    // execute all handlers
    await Promise.all(
      eventHandlers.map((handler) =>
        handler(payload).catch((error) => {
          console.error(`Error in event handler for ${event}:`, error);
        })
      )
    );
  }

  /** clear all handlers (for testing) */
  static clear(): void {
    this.handlers = {};
  }
}
