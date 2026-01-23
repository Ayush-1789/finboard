import ApiClient from './apiClient';
import type { StockData, ChartDataPoint } from '@/types/api';

// Calls our server-side proxy route, which injects the x-api-key securely.
const BASE_URL = '/api/indianapi';

const toNumber = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  const cleaned = String(value).replace(/,/g, '').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

const inferNameFromTicker = (ticker: string) => {
  return ticker;
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

class IndianApiService {
  private client: ApiClient;

  constructor() {
    // Auth is via x-api-key header in the server-side proxy route.
    this.client = new ApiClient(BASE_URL);
  }

  async getStockByName(name: string) {
    return this.client.get<any>('', { path: '/stock', name }, false);
  }

  async getTrending() {
    return this.client.get<any>('', { path: '/trending' }, false);
  }

  async getHistoricalPrice(stock_name: string, period: '1m' | '6m' | '1yr' | '3yr' | '5yr' | '10yr' | 'max' = '1yr') {
    return this.client.get<any>('', { path: '/historical_data', stock_name, period, filter: 'price' }, false);
  }

  async getQuote(stockName: string, exchange: 'NSE' | 'BSE' = 'NSE'): Promise<StockData> {
    const data = await this.getStockByName(stockName);

    const bse = data?.currentPrice?.BSE;
    const nse = data?.currentPrice?.NSE;
    const price = exchange === 'BSE' ? toNumber(bse) : toNumber(nse);

    const percentChange = toNumber(data?.percentChange);
    // net change isn't always present in /stock response; approximate from %
    const change = price * (percentChange / 100);

    return {
      symbol: `${data?.tickerId || stockName}.${exchange === 'BSE' ? 'BO' : 'NS'}`,
      name: data?.companyName || inferNameFromTicker(stockName),
      price,
      change,
      changePercent: percentChange,
      high: toNumber(data?.yearHigh),
      low: toNumber(data?.yearLow),
    };
  }

  async getTopGainersLosers(): Promise<{ gainers: StockData[]; losers: StockData[] }> {
    const data = await this.getTrending();
    const gainersRaw = data?.trending_stocks?.top_gainers || [];
    const losersRaw = data?.trending_stocks?.top_losers || [];

    const mapItem = (item: any): StockData => {
      const price = toNumber(item.price);
      const changePercent = toNumber(item.percent_change);
      const change = item.net_change !== undefined ? toNumber(item.net_change) : price * (changePercent / 100);

      return {
        symbol: String(item.ticker_id || item.ticker || item.ric || ''),
        name: String(item.company_name || item.company || item.ticker_id || ''),
        price,
        change,
        changePercent,
        volume: item.volume !== undefined ? toNumber(item.volume) : undefined,
        high: item.high !== undefined ? toNumber(item.high) : undefined,
        low: item.low !== undefined ? toNumber(item.low) : undefined,
        open: item.open !== undefined ? toNumber(item.open) : undefined,
        close: item.close !== undefined ? toNumber(item.close) : undefined,
      };
    };

    return {
      gainers: gainersRaw.map(mapItem),
      losers: losersRaw.map(mapItem),
    };
  }

  async getChartData(stockName: string, points: number = 50): Promise<ChartDataPoint[]> {
    const data = await this.getHistoricalPrice(stockName, '1yr');
    const datasets = data?.datasets || [];

    // Prefer "Price" dataset
    const priceDataset = datasets.find((d: any) => String(d.metric || '').toLowerCase() === 'price') || datasets[0];
    const values: Array<any> = priceDataset?.values || [];

    // values are like: ["2024-06-27", "3934.15"]
    const parsed = values
      .map((row: any) => {
        const dateStr = row?.[0];
        const v = row?.[1];
        if (!dateStr) return null;
        const close = toNumber(v);
        // We don't get OHLC from this endpoint; approximate OHLC around close.
        const open = close * (1 + (Math.random() - 0.5) * 0.01);
        const high = Math.max(open, close) * (1 + Math.random() * 0.01);
        const low = Math.min(open, close) * (1 - Math.random() * 0.01);

        return {
          timestamp: new Date(dateStr).toISOString(),
          open: clamp(open, 0, Number.MAX_SAFE_INTEGER),
          high: clamp(high, 0, Number.MAX_SAFE_INTEGER),
          low: clamp(low, 0, Number.MAX_SAFE_INTEGER),
          close: clamp(close, 0, Number.MAX_SAFE_INTEGER),
        } as ChartDataPoint;
      })
      .filter(Boolean) as ChartDataPoint[];

    return parsed.slice(-points);
  }
}

export const indianApiService = new IndianApiService();
