import axios, { AxiosInstance, AxiosError } from 'axios';
import type { ApiError } from '@/types/api';
import { cacheManager } from '@/lib/utils/cache';

class ApiClient {
  private client: AxiosInstance;
  private apiKey?: string;

  constructor(baseUrl: string, apiKey?: string, timeout: number = 10000) {
    this.apiKey = apiKey;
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
    const cacheKey = `api_${endpoint}_${JSON.stringify(params)}`;

    if (useCache && cacheManager.has(cacheKey)) {
      const cached = cacheManager.get<T>(cacheKey);
      if (cached) return cached;
    }

    try {
      const response = await this.client.get<T>(endpoint, {
        params: {
          ...params,
          ...(this.apiKey ? { apikey: this.apiKey } : {}),
        },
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
