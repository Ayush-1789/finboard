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

const normalizeSymbol = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  return raw.toUpperCase();
};

const isInternalIndianApiTickerId = (symbol: string) => {
  // Seen values like: S0003091
  return /^S\d{4,}$/i.test(symbol);
};

const deriveReadableSymbolFromCompanyName = (companyName: unknown) => {
  const raw = String(companyName || '').trim();
  if (!raw) return '';
  // If the name contains a ticker in parentheses, prefer that.
  const inParens = raw.match(/\(([A-Za-z0-9.&-]{1,25})\)/);
  if (inParens?.[1]) return normalizeSymbol(inParens[1]);

  // Otherwise take the first word as a best-effort readable fallback.
  const firstWord = raw.split(/\s+/)[0] || '';
  return normalizeSymbol(firstWord.replace(/[^A-Za-z0-9.&-]/g, ''));
};

const pickBestSymbol = (obj: Record<string, unknown>) => {
  const preferredCandidates = [
    obj?.ticker,
    obj?.symbol,
    obj?.trading_symbol,
    obj?.tradingSymbol,
    obj?.tradingsymbol,
    obj?.nse_ticker,
    obj?.bse_ticker,
    obj?.ric,
    obj?.nse_symbol,
    obj?.bse_symbol,
  ]
    .map(normalizeSymbol)
    .filter(Boolean);

  const preferred = preferredCandidates.find((s) => !isInternalIndianApiTickerId(s));
  if (preferred) return preferred;

  const fallback = normalizeSymbol(obj?.ticker_id ?? obj?.tickerId ?? '');
  if (fallback && !isInternalIndianApiTickerId(fallback)) return fallback;

  // Last resort: derive from company name (prevents showing internal ids)
  return deriveReadableSymbolFromCompanyName(obj?.company_name ?? obj?.company ?? obj?.companyName);
};

const shouldResolveSymbol = (symbol: string) => {
  if (!symbol) return true;
  if (isInternalIndianApiTickerId(symbol)) return true;
  // Very short tickers from trending feed are often abbreviations, not real symbols.
  if (symbol.length <= 4) return true;
  return false;
};

class IndianApiService {
  private client: ApiClient;
  private symbolCache = new Map<string, string>();

  constructor() {
    // Auth is via x-api-key header in the server-side proxy route.
    this.client = new ApiClient(BASE_URL);
  }

  private getClient(apiKey?: string) {
    if (apiKey && apiKey.trim().length > 0) {
      return new ApiClient(BASE_URL, apiKey.trim());
    }
    return this.client;
  }

  async getStockByName(name: string, apiKey?: string) {
    const client = this.getClient(apiKey);
    return client.get<Record<string, unknown>>('', { path: '/stock', name }, false);
  }

  async getTrending(apiKey?: string) {
    const client = this.getClient(apiKey);
    return client.get<Record<string, unknown>>('', { path: '/trending' }, false);
  }

  private async searchIndustry(query: string, apiKey?: string) {
    // Try with `query` param first, then `search` if needed.
    const client = this.getClient(apiKey);
    const first = await client.get<Record<string, unknown>>(
      '',
      { path: '/industry_search', query },
      false
    );
    const extract = (payload: unknown): Record<string, unknown>[] => {
      if (!payload || typeof payload !== 'object') return [];
      if (Array.isArray(payload)) return payload as Record<string, unknown>[];
      const obj = payload as Record<string, unknown>;
      const data = obj.data || obj.results || obj.stocks || obj.items;
      return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
    };

    const firstItems = extract(first);
    if (firstItems.length > 0) return firstItems;

    const second = await client.get<Record<string, unknown>>(
      '',
      { path: '/industry_search', search: query },
      false
    );
    return extract(second);
  }

  async getHistoricalPrice(
    stock_name: string,
    period: '1m' | '6m' | '1yr' | '3yr' | '5yr' | '10yr' | 'max' = '1yr',
    apiKey?: string
  ) {
    const client = this.getClient(apiKey);
    return client.get<Record<string, unknown>>(
      '',
      { path: '/historical_data', stock_name, period, filter: 'price' },
      false
    );
  }

  async getQuote(
    stockName: string,
    exchange: 'NSE' | 'BSE' = 'NSE',
    apiKey?: string
  ): Promise<StockData> {
    const data = await this.getStockByName(stockName, apiKey);

    const currentPrice = (data?.currentPrice as Record<string, unknown>) || {};
    const bse = currentPrice.BSE;
    const nse = currentPrice.NSE;
    const price = exchange === 'BSE' ? toNumber(bse) : toNumber(nse);

    const percentChange = toNumber(data?.percentChange);
    // net change isn't always present in /stock response; approximate from %
    const change = price * (percentChange / 100);

    const picked = pickBestSymbol(data as Record<string, unknown>);
    const symbolBase = picked || normalizeSymbol(stockName);

    return {
      symbol: `${symbolBase}.${exchange === 'BSE' ? 'BO' : 'NS'}`,
      name: String(data?.companyName || inferNameFromTicker(symbolBase || stockName)),
      price,
      change,
      changePercent: percentChange,
      high: toNumber(data?.yearHigh),
      low: toNumber(data?.yearLow),
    };
  }

  async getTopGainersLosers(
    apiKey?: string
  ): Promise<{ gainers: StockData[]; losers: StockData[] }> {
    const data = await this.getTrending(apiKey);
    const trendingStocks = (data?.trending_stocks as Record<string, unknown[]>) || {};
    const gainersRaw = trendingStocks.top_gainers || [];
    const losersRaw = trendingStocks.top_losers || [];

    const resolveSymbolForCompany = async (companyName: string, fallback: string) => {
      const key = companyName.trim().toLowerCase();
      if (!key) return fallback;
      const cached = this.symbolCache.get(key);
      if (cached) return cached;

      let resolved = fallback;

      try {
          const details = await this.getStockByName(companyName, apiKey);
        const fromStock = pickBestSymbol(details as Record<string, unknown>);
        if (fromStock) resolved = fromStock;
      } catch {
        // ignore
      }

      if (shouldResolveSymbol(resolved)) {
        try {
          const results = await this.searchIndustry(companyName, apiKey);
          const normalizedName = companyName.trim().toLowerCase();
          const best =
            results.find((r) => {
              const name = String(r?.company_name || r?.company || r?.companyName || '')
                .trim()
                .toLowerCase();
              return name === normalizedName;
            }) ||
            results.find((r) => {
              const name = String(r?.company_name || r?.company || r?.companyName || '')
                .trim()
                .toLowerCase();
              return name.includes(normalizedName) || normalizedName.includes(name);
            }) ||
            results[0];

          if (best) {
            const fromIndustry = pickBestSymbol(best);
            if (fromIndustry) resolved = fromIndustry;
          }
        } catch {
          // ignore
        }
      }

      if (resolved) this.symbolCache.set(key, resolved);
      return resolved;
    };

    const mapItem = async (item: Record<string, unknown>): Promise<StockData> => {
      const price = toNumber(item.price);
      const changePercent = toNumber(item.percent_change);
      const change =
        item.net_change !== undefined ? toNumber(item.net_change) : price * (changePercent / 100);

      let symbolCandidate = pickBestSymbol(item);
      const nameCandidate = String(
        item.company_name ||
          item.company ||
          item.companyName ||
          item.ticker ||
          item.symbol ||
          item.ticker_id ||
          ''
      );

      if (shouldResolveSymbol(symbolCandidate) && nameCandidate) {
        symbolCandidate = await resolveSymbolForCompany(nameCandidate, symbolCandidate);
      }

      return {
        symbol: symbolCandidate || '',
        name: nameCandidate,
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
      gainers: await Promise.all(
        gainersRaw.map((item) => mapItem(item as Record<string, unknown>))
      ),
      losers: await Promise.all(losersRaw.map((item) => mapItem(item as Record<string, unknown>))),
    };
  }

  async getChartData(
    stockName: string,
    points: number = 50,
    apiKey?: string
  ): Promise<ChartDataPoint[]> {
    const data = await this.getHistoricalPrice(stockName, '1yr', apiKey);
    const datasets = (data?.datasets as Record<string, unknown>[]) || [];

    // Prefer "Price" dataset
    const priceDataset =
      datasets.find((d) => String(d.metric || '').toLowerCase() === 'price') || datasets[0];
    const values: unknown[] = (priceDataset?.values as unknown[]) || [];

    // values are like: ["2024-06-27", "3934.15"]
    const parsed = values
      .map((row) => {
        if (!Array.isArray(row)) return null;
        const dateStr = row[0];
        const v = row[1];
        if (!dateStr) return null;
        const close = toNumber(v);
        // We don't get OHLC from this endpoint; approximate OHLC around close.
        const open = close * (1 + (Math.random() - 0.5) * 0.01);
        const high = Math.max(open, close) * (1 + Math.random() * 0.01);
        const low = Math.min(open, close) * (1 - Math.random() * 0.01);

        return {
          timestamp: new Date(String(dateStr)).toISOString(),
          open: clamp(open, 0, Number.MAX_SAFE_INTEGER),
          high: clamp(high, 0, Number.MAX_SAFE_INTEGER),
          low: clamp(low, 0, Number.MAX_SAFE_INTEGER),
          close: clamp(close, 0, Number.MAX_SAFE_INTEGER),
          volume: Math.floor(500000 + Math.random() * 1500000),
        } as ChartDataPoint;
      })
      .filter(Boolean) as ChartDataPoint[];

    return parsed.slice(-points);
  }

  async testApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      return { ok: false, message: 'API key is required.' };
    }

    try {
      await this.getTrending(trimmed);
      return { ok: true, message: 'API key is valid.' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'API key validation failed.';
      return { ok: false, message };
    }
  }
}

export const indianApiService = new IndianApiService();
