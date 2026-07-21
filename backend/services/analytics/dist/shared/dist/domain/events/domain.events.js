"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DomainEvents = void 0;
/**
 * DOMAIN EVENT BUS
 * Decouples services via events
 */
class DomainEvents {
    /** register event handler*/
    static on(event, handler) {
        if (!this.handlers[event]) {
            this.handlers[event] = [];
        }
        this.handlers[event].push(handler);
    }
    /** emit domain event */
    static async emit(event, payload) {
        const eventHandlers = this.handlers[event] || [];
        // execute all handlers
        await Promise.all(eventHandlers.map((handler) => handler(payload).catch((error) => {
            console.error(`Error in event handler for ${event}:`, error);
        })));
    }
    /** clear all handlers (for testing) */
    static clear() {
        this.handlers = {};
    }
}
exports.DomainEvents = DomainEvents;
DomainEvents.handlers = {};
