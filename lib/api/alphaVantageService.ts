import ApiClient from './apiClient';
import type { StockData, ChartDataPoint } from '@/types/api';

const API_KEY = process.env.NEXT_PUBLIC_ALPHA_VANTAGE_API_KEY || 'demo';
const BASE_URL = 'https://www.alphavantage.co/query';

class AlphaVantageService {
  private client: ApiClient;
  private requestQueue: Array<() => Promise<void>> = [];
  private isProcessing = false;
  private lastRequestTime = 0;
  private readonly MIN_REQUEST_INTERVAL = 1100; // 1.1 seconds to be safe

  constructor() {
    this.client = new ApiClient(BASE_URL, API_KEY, 10000, true); // true = API key in params
  }

  private getClient(apiKey?: string) {
    if (apiKey && apiKey.trim().length > 0) {
      return new ApiClient(BASE_URL, apiKey.trim(), 10000, true);
    }
    return this.client;
  }

  private async queueRequest<T>(requestFn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.requestQueue.push(async () => {
        try {
          const result = await requestFn();
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });
      this.processQueue();
    });
  }

  private async processQueue() {
    if (this.isProcessing || this.requestQueue.length === 0) {
      return;
    }

    this.isProcessing = true;

    while (this.requestQueue.length > 0) {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;

      if (timeSinceLastRequest < this.MIN_REQUEST_INTERVAL) {
        await new Promise((resolve) =>
          setTimeout(resolve, this.MIN_REQUEST_INTERVAL - timeSinceLastRequest)
        );
      }

      const request = this.requestQueue.shift();
      if (request) {
        this.lastRequestTime = Date.now();
        await request();
      }
    }

    this.isProcessing = false;

    // Re-check queue in case new requests were added during the window
    // between loop finishing and isProcessing being set to false
    if (this.requestQueue.length > 0) {
      this.processQueue();
    }
  }

  private assertApiResponse(data: unknown) {
    if (!data || typeof data !== 'object') {
      throw new Error('Empty API response');
    }

    const response = data as Record<string, unknown>;

    if (response['Error Message']) {
      throw new Error(String(response['Error Message']));
    }

    if (response['Note'] || response['Information']) {
      const message = String(response['Note'] || response['Information']);
      // Alpha Vantage returns Information field for rate limits
      // Only treat as rate limit if it explicitly mentions rate limiting
      if (
        message.includes('rate limit') ||
        message.includes('per second') ||
        message.includes('per minute') ||
        message.includes('sparingly')
      ) {
        throw new Error('API_RATE_LIMIT_PER_SECOND');
      }
      if (
        message.includes('daily') &&
        (message.includes('limit') || message.includes('exceeded'))
      ) {
        throw new Error('API_RATE_LIMIT_DAILY');
      }
      // If it's just an informational message, log it but don't throw
      console.warn('AlphaVantage API Note/Information:', message);
    }
  }

  async getQuote(symbol: string, apiKey?: string): Promise<StockData> {
    return this.queueRequest(async () => {
      const client = this.getClient(apiKey);
      const data = await client.get<Record<string, unknown>>('', {
        function: 'GLOBAL_QUOTE',
        symbol,
      });

      this.assertApiResponse(data);

      const quote = (data['Global Quote'] as Record<string, string>) || {};

      if (!quote || Object.keys(quote).length === 0) {
        throw new Error('No data available for this symbol');
      }

      return {
        symbol: quote['01. symbol'],
        name: symbol,
        price: parseFloat(quote['05. price']) || 0,
        change: parseFloat(quote['09. change']) || 0,
        changePercent: parseFloat((quote['10. change percent'] || '0').replace('%', '')),
        volume: parseInt(quote['06. volume'], 10) || 0,
        high: parseFloat(quote['03. high']) || 0,
        low: parseFloat(quote['04. low']) || 0,
        open: parseFloat(quote['02. open']) || 0,
        close: parseFloat(quote['08. previous close']) || 0,
      };
    });
  }

  async getTopGainersLosers(apiKey?: string): Promise<{
    gainers: StockData[];
    losers: StockData[];
  }> {
    return this.queueRequest(async () => {
      const client = this.getClient(apiKey);
      const data = await client.get<Record<string, unknown>>('', {
        function: 'TOP_GAINERS_LOSERS',
      });

      this.assertApiResponse(data);

      const mapItem = (item: Record<string, string>) => ({
        symbol: item.ticker,
        name: item.ticker,
        price: parseFloat(item.price) || 0,
        change: parseFloat(item.change_amount) || 0,
        changePercent: parseFloat((item.change_percentage || '0').replace('%', '')),
        volume: parseInt(item.volume, 10) || 0,
      });

      const gainers = ((data.top_gainers as Record<string, string>[]) || [])
        .slice(0, 10)
        .map(mapItem);
      const losers = ((data.top_losers as Record<string, string>[]) || [])
        .slice(0, 10)
        .map(mapItem);

      return { gainers, losers };
    });
  }

  async getIntradayData(
    symbol: string,
    interval: '1min' | '5min' | '15min' | '30min' | '60min' = '5min',
    apiKey?: string
  ): Promise<ChartDataPoint[]> {
    return this.queueRequest(async () => {
      const client = this.getClient(apiKey);
      const data = await client.get<Record<string, unknown>>('', {
        function: 'TIME_SERIES_INTRADAY',
        symbol,
        interval,
        outputsize: 'compact',
      });

      this.assertApiResponse(data);

      const timeSeries =
        (data[`Time Series (${interval})`] as Record<string, Record<string, string>>) || {};

      if (!timeSeries || Object.keys(timeSeries).length === 0) {
        throw new Error('No intraday data available');
      }

      return Object.entries(timeSeries)
        .map(([timestamp, values]) => ({
          timestamp,
          open: parseFloat(values['1. open']),
          high: parseFloat(values['2. high']),
          low: parseFloat(values['3. low']),
          close: parseFloat(values['4. close']),
          volume: parseInt(values['5. volume']),
        }))
        .reverse();
    });
  }

  async getDailyData(symbol: string, apiKey?: string): Promise<ChartDataPoint[]> {
    return this.queueRequest(async () => {
      const client = this.getClient(apiKey);
      const data = await client.get<Record<string, unknown>>('', {
        function: 'TIME_SERIES_DAILY',
        symbol,
        outputsize: 'compact',
      });

      this.assertApiResponse(data);

      const timeSeries =
        (data['Time Series (Daily)'] as Record<string, Record<string, string>>) || {};

      if (!timeSeries || Object.keys(timeSeries).length === 0) {
        throw new Error('No daily data available');
      }

      return Object.entries(timeSeries)
        .map(([timestamp, values]) => ({
          timestamp,
          open: parseFloat(values['1. open']),
          high: parseFloat(values['2. high']),
          low: parseFloat(values['3. low']),
          close: parseFloat(values['4. close']),
          volume: parseInt(values['5. volume']),
        }))
        .reverse();
    });
  }

  async searchSymbols(query: string, apiKey?: string): Promise<Array<{ symbol: string; name: string }>> {
    return this.queueRequest(async () => {
      const client = this.getClient(apiKey);
      const data = await client.get<Record<string, unknown>>(
        '',
        {
          function: 'SYMBOL_SEARCH',
          keywords: query,
        },
        false
      );

      this.assertApiResponse(data);

      const matches = (data.bestMatches as Record<string, string>[]) || [];

      return matches.map((match) => ({
        symbol: match['1. symbol'],
        name: match['2. name'],
      }));
    });
  }

  async testApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      return { ok: false, message: 'API key is required.' };
    }

    const client = this.getClient(trimmed);
    try {
      const data = await client.get<Record<string, unknown>>('', {
        function: 'GLOBAL_QUOTE',
        symbol: 'IBM',
      }, false);

      this.assertApiResponse(data);

      const quote = (data['Global Quote'] as Record<string, string>) || {};
      if (!quote || Object.keys(quote).length === 0) {
        return { ok: false, message: 'No data returned for the test symbol.' };
      }

      return { ok: true, message: 'API key is valid.' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'API key validation failed.';
      return { ok: false, message };
    }
  }
}

export const alphaVantageService = new AlphaVantageService();
