import type { CachedData } from '@/types/widget';

const cache = new Map<string, CachedData>();

const DEFAULT_TTL = 5 * 60 * 1000;

export const cacheManager = {
  get: <T>(key: string): T | null => {
    const cached = cache.get(key);
    
    if (!cached) return null;
    
    if (Date.now() > cached.expiresAt) {
      cache.delete(key);
      return null;
    }
    
    return cached.data as T;
  },

  set: <T>(key: string, data: T, ttl: number = DEFAULT_TTL): void => {
    const cachedData: CachedData = {
      data,
      timestamp: Date.now(),
      expiresAt: Date.now() + ttl,
    };
    
    cache.set(key, cachedData);
  },

  has: (key: string): boolean => {
    const cached = cache.get(key);
    
    if (!cached) return false;
    
    if (Date.now() > cached.expiresAt) {
      cache.delete(key);
      return false;
    }
    
    return true;
  },

  invalidate: (key: string): void => {
    cache.delete(key);
  },

  invalidatePattern: (pattern: string): void => {
    const keys = Array.from(cache.keys());
    keys.forEach(key => {
      if (key.includes(pattern)) {
        cache.delete(key);
      }
    });
  },

  clear: (): void => {
    cache.clear();
  },

  getStats: () => ({
    size: cache.size,
    keys: Array.from(cache.keys()),
  }),
};
