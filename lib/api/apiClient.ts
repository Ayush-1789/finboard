import axios, { AxiosInstance, AxiosError } from 'axios';
import type { ApiError } from '@/types/api';
import { cacheManager } from '@/lib/utils/cache';

/**
 * Stable JSON stringifier that sorts object keys recursively
 * to ensure consistent cache keys regardless of key order
 */
function stableStringify(obj: unknown): string {
  if (obj === null || obj === undefined) {
    return String(obj);
  }

  if (typeof obj !== 'object') {
    return JSON.stringify(obj);
  }

  if (Array.isArray(obj)) {
    return '[' + obj.map(stableStringify).join(',') + ']';
  }

  const sortedKeys = Object.keys(obj).sort();
  const pairs = sortedKeys.map((key) => {
    const value = (obj as Record<string, unknown>)[key];
    return JSON.stringify(key) + ':' + stableStringify(value);
  });

  return '{' + pairs.join(',') + '}';
}

class ApiClient {
  private client: AxiosInstance;
  private apiKey?: string;
  private apiKeyInParams: boolean;

  constructor(
    baseUrl: string,
    apiKey?: string,
    timeout: number = 10000,
    apiKeyInParams: boolean = false
  ) {
    this.apiKey = apiKey;
    this.apiKeyInParams = apiKeyInParams;
    this.client = axios.create({
      baseURL: baseUrl,
      timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        const apiError: ApiError = {
          message: error.message,
          code: error.code,
          statusCode: error.response?.status,
          response: error.response
            ? {
                data: error.response.data,
              }
            : undefined,
        };
        return Promise.reject(apiError);
      }
    );
  }

  async get<T>(
    endpoint: string,
    params?: Record<string, string | number | boolean>,
    useCache: boolean = true,
    cacheTTL?: number
  ): Promise<T> {
    const cacheKey = `api_${endpoint}_${stableStringify(params)}`;

    if (useCache && cacheManager.has(cacheKey)) {
      const cached = cacheManager.get<T>(cacheKey);
      if (cached) return cached;
    }

    try {
      // Add API key to params if configured to do so (e.g., AlphaVantage)
      const requestParams =
        this.apiKey && this.apiKeyInParams ? { ...params, apikey: this.apiKey } : params;

      const response = await this.client.get<T>(endpoint, {
        params: requestParams,
        headers: this.apiKey && !this.apiKeyInParams ? { 'X-API-Key': this.apiKey } : undefined,
      });

      if (useCache) {
        cacheManager.set(cacheKey, response.data, cacheTTL);
      }

      return response.data;
    } catch (error) {
      throw error;
    }
  }

  invalidateCache(pattern?: string) {
    if (pattern) {
      cacheManager.invalidatePattern(pattern);
    } else {
      cacheManager.clear();
    }
  }
}

export default ApiClient;
