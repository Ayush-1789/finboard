import type { ChartDataPoint, StockData } from '@/types/api';
import { alphaVantageService } from './alphaVantageService';
import { mockDataService } from './mockDataService';
import { indianApiService } from './indianApiService';
import type { DataSource } from '@/lib/store/dataSourceStore';
import type { Market } from '@/types/widget';

const IN_SYMBOLS = [
  'RELIANCE.BSE',
  'TCS.BSE',
  'INFY.BSE',
  'HDFCBANK.BSE',
  'ICICIBANK.BSE',
  'ITC.BSE',
  'SBIN.BSE',
  'LT.BSE',
  'HINDUNILVR.BSE',
  'BHARTIARTL.BSE',
];

// Reserved for future use
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _IN_SYMBOLS = IN_SYMBOLS;

const normalizeSymbolForMarket = (symbol: string, market: Market) => {
  const trimmed = symbol.trim();
  if (market !== 'in') return trimmed;
  // If user enters RELIANCE, assume BSE
  if (!trimmed.includes('.')) return `${trimmed}.BSE`;
  return trimmed;
};

const getService = (source: DataSource) => {
  return source === 'alpha' ? alphaVantageService : mockDataService;
};

export const dataService = {
  async getQuote(
    symbol: string,
    source: DataSource = 'mock',
    market: Market = 'us',
    apiKey?: string
  ): Promise<StockData> {
    const service = getService(source);
    const sym = normalizeSymbolForMarket(symbol, market);
    if (source === 'alpha') {
      if (market === 'in') {
        // IndianAPI uses company name / tickerId, not .BSE/.NSE
        // Detect exchange from suffix and strip it
        const match = sym.match(/\.(BSE|NSE|BO|NS)$/i);
        const name = sym.replace(/\.(BSE|NSE|BO|NS)$/i, '');

        // Map suffix to exchange: BSE/BO -> BSE, NSE/NS -> NSE, default to NSE
        let exchange: 'NSE' | 'BSE' = 'NSE';
        if (match) {
          const suffix = match[1].toUpperCase();
          exchange = suffix === 'BSE' || suffix === 'BO' ? 'BSE' : 'NSE';
        }

        return indianApiService.getQuote(name, exchange, apiKey);
      }
      return (service as typeof alphaVantageService).getQuote(sym, apiKey);
    }
    return (service as typeof mockDataService).getQuote(sym, market);
  },

  async getTopGainers(
    source: DataSource = 'mock',
    market: Market = 'us',
    apiKey?: string
  ): Promise<StockData[]> {
    const service = getService(source);
    if (source === 'alpha') {
      if (market === 'in') {
        const { gainers } = await indianApiService.getTopGainersLosers(apiKey);
        return gainers.slice(0, 5);
      }
      const { gainers } = await (service as typeof alphaVantageService).getTopGainersLosers(apiKey);
      return gainers;
    }
    return (service as typeof mockDataService).getTopGainers(market);
  },

  async getTopLosers(
    source: DataSource = 'mock',
    market: Market = 'us',
    apiKey?: string
  ): Promise<StockData[]> {
    const service = getService(source);
    if (source === 'alpha') {
      if (market === 'in') {
        const { losers } = await indianApiService.getTopGainersLosers(apiKey);
        return losers.slice(0, 5);
      }
      const { losers } = await (service as typeof alphaVantageService).getTopGainersLosers(apiKey);
      return losers;
    }
    return (service as typeof mockDataService).getTopLosers(market);
  },

  async getStockList(
    count: number = 20,
    source: DataSource = 'mock',
    market: Market = 'us',
    apiKey?: string
  ): Promise<StockData[]> {
    const service = getService(source);
    if (source === 'alpha') {
      if (market === 'in') {
        const { gainers, losers } = await indianApiService.getTopGainersLosers(apiKey);
        return [...gainers, ...losers].slice(0, count);
      }
      const { gainers, losers } = await (
        service as typeof alphaVantageService
      ).getTopGainersLosers(apiKey);
      return [...gainers, ...losers].slice(0, count);
    }
    return (service as typeof mockDataService).getStockList(count, market);
  },

  async getChartData(
    symbol: string,
    points: number = 50,
    source: DataSource = 'mock',
    market: Market = 'us',
    interval: 'daily' | 'weekly' | 'monthly' = 'daily',
    apiKey?: string
  ): Promise<ChartDataPoint[]> {
    const service = getService(source);
    const sym = normalizeSymbolForMarket(symbol, market);
    if (source === 'alpha') {
      // Alpha services (AlphaVantage and IndianAPI) only provide daily data.
      // For weekly/monthly intervals, we fetch more daily points and let the
      // caller (ChartWidget) aggregate them. This ensures consistent behavior.

      if (interval !== 'daily') {
        // Fetch more daily points to allow proper aggregation
        // Weekly needs ~7x points, monthly needs ~30x points
        const multiplier = interval === 'weekly' ? 7 : 30;
        const dailyPoints = points * multiplier;

        if (market === 'in') {
          const name = sym.replace(/\.(BSE|NSE|BO|NS)$/i, '');
          return indianApiService.getChartData(name, dailyPoints, apiKey);
        }
        const daily = await (service as typeof alphaVantageService).getDailyData(sym, apiKey);
        return daily.slice(-dailyPoints);
      }

      // Daily interval - fetch requested points
      if (market === 'in') {
        const name = sym.replace(/\.(BSE|NSE|BO|NS)$/i, '');
        return indianApiService.getChartData(name, points, apiKey);
      }
      const daily = await (service as typeof alphaVantageService).getDailyData(sym, apiKey);
      return daily.slice(-points);
    }
    return (service as typeof mockDataService).getChartData(sym, points, market, interval);
  },

  async testAlphaVantageKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
    return alphaVantageService.testApiKey(apiKey);
  },

  async testIndianApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
    return indianApiService.testApiKey(apiKey);
  },

  async searchSymbols(query: string, source: DataSource = 'mock', market: Market = 'us') {
    const service = getService(source);
    const results = await service.searchSymbols(query);
    if (market === 'in') {
      return results.filter(
        (r: { symbol?: string }) =>
          typeof r.symbol === 'string' && (r.symbol.endsWith('.BSE') || r.symbol.endsWith('.NSE'))
      );
    }
    return results;
  },
};
