// backend/services/webhook/__tests__/__mocks__/redis.mock.ts
import { vi } from "vitest";

export const redisMock = {
  cache: vi.fn(),
  getCache: vi.fn(),
  incr: vi.fn(),
  expire: vi.fn(),
  checkRateLimit: vi.fn(),
};
