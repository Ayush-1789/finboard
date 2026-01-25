import type { StockData, ChartDataPoint } from '@/types/api';
import type { Market } from '@/types/widget';

const MOCK_SYMBOLS_US = ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA', 'META', 'NVDA', 'AMD', 'INTC', 'NFLX'];
const MOCK_SYMBOLS_IN = ['RELIANCE.BSE', 'TCS.BSE', 'INFY.BSE', 'HDFCBANK.BSE', 'ICICIBANK.BSE', 'ITC.BSE', 'SBIN.BSE', 'LT.BSE', 'HINDUNILVR.BSE', 'BHARTIARTL.BSE'];

const getMockSymbols = (market: Market = 'us') => (market === 'in' ? MOCK_SYMBOLS_IN : MOCK_SYMBOLS_US);

const getMockCompanyName = (symbol: string, market: Market) => {
  if (market === 'in') {
    const base = symbol.replace(/\.(BSE|NSE)$/i, '');
    return `${base} Ltd.`;
  }
  return `${symbol} Inc.`;
};

// Reserved for future use
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _generateRandomPrice = (base: number, variance: number = 10): number => {
  return base + (Math.random() - 0.5) * variance;
};

const generateRandomChange = (): number => {
  return (Math.random() - 0.5) * 10;
};

export const mockDataService = {
  getQuote: async (symbol: string, market: Market = 'us'): Promise<StockData> => {
    await new Promise(resolve => setTimeout(resolve, 500));

    const basePrice = market === 'in'
      ? 800 + Math.random() * 2200
      : 100 + Math.random() * 200;
    const change = generateRandomChange();
    
    return {
      symbol,
      name: getMockCompanyName(symbol, market),
      price: basePrice,
      change,
      changePercent: (change / basePrice) * 100,
      volume: Math.floor(Math.random() * 10000000),
      high: basePrice + Math.random() * 5,
      low: basePrice - Math.random() * 5,
      open: basePrice - Math.random() * 2,
      close: basePrice,
      marketCap: Math.floor(Math.random() * 1000000000000),
    };
  },

  getTopGainers: async (market: Market = 'us'): Promise<StockData[]> => {
    await new Promise(resolve => setTimeout(resolve, 500));

    const symbols = getMockSymbols(market);
    
    return symbols.slice(0, 5).map(symbol => {
      const basePrice = market === 'in'
        ? 800 + Math.random() * 2200
        : 100 + Math.random() * 200;
      const change = 2 + Math.random() * 8;
      
      return {
        symbol,
        name: getMockCompanyName(symbol, market),
        price: basePrice,
        change,
        changePercent: (change / basePrice) * 100,
        volume: Math.floor(Math.random() * 10000000),
      };
    });
  },

  getTopLosers: async (market: Market = 'us'): Promise<StockData[]> => {
    await new Promise(resolve => setTimeout(resolve, 500));

    const symbols = getMockSymbols(market);
    
    return symbols.slice(5, 10).map(symbol => {
      const basePrice = market === 'in'
        ? 800 + Math.random() * 2200
        : 100 + Math.random() * 200;
      const change = -(2 + Math.random() * 8);
      
      return {
        symbol,
        name: getMockCompanyName(symbol, market),
        price: basePrice,
        change,
        changePercent: (change / basePrice) * 100,
        volume: Math.floor(Math.random() * 10000000),
      };
    });
  },

  getStockList: async (count: number = 20, market: Market = 'us'): Promise<StockData[]> => {
    await new Promise(resolve => setTimeout(resolve, 500));

    const symbols = getMockSymbols(market);
    
    return Array.from({ length: count }, (_, i) => {
      const symbol = symbols[i % symbols.length] + (market === 'us' && i > 9 ? i : '');
      const basePrice = market === 'in'
        ? 800 + Math.random() * 2200
        : 50 + Math.random() * 300;
      const change = generateRandomChange();
      
      return {
        symbol,
        name: market === 'in' ? getMockCompanyName(symbol, market) : `${symbol} Corporation`,
        price: basePrice,
        change,
        changePercent: (change / basePrice) * 100,
        volume: Math.floor(Math.random() * 10000000),
        marketCap: Math.floor(Math.random() * 1000000000000),
        high: basePrice + Math.random() * 5,
        low: basePrice - Math.random() * 5,
        open: basePrice - Math.random() * 2,
        close: basePrice,
      };
    });
  },

  getChartData: async (
    symbol: string,
    points: number = 50,
    market: Market = 'us',
    interval: 'daily' | 'weekly' | 'monthly' = 'daily'
  ): Promise<ChartDataPoint[]> => {
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const now = Date.now();
    const intervalMs = interval === 'monthly'
      ? 30 * 24 * 60 * 60 * 1000
      : interval === 'weekly'
        ? 7 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
    let basePrice = market === 'in'
      ? 900 + Math.random() * 1800
      : 100 + Math.random() * 100;
    
    return Array.from({ length: points }, (_, i) => {
      const timestamp = new Date(now - (points - i - 1) * intervalMs).toISOString();
      const open = basePrice;
      const change = (Math.random() - 0.5) * (interval === 'daily' ? 5 : interval === 'weekly' ? 12 : 20);
      const close = basePrice + change;
      const high = Math.max(open, close) + Math.random() * 2;
      const low = Math.min(open, close) - Math.random() * 2;
      
      basePrice = close;
      
      return {
        timestamp,
        open,
        high,
        low,
        close,
        volume: Math.floor(Math.random() * 1000000),
      };
    });
  },

  searchSymbols: async (query: string): Promise<Array<{ symbol: string; name: string }>> => {
    await new Promise(resolve => setTimeout(resolve, 300));

    const allSymbols = [...MOCK_SYMBOLS_US, ...MOCK_SYMBOLS_IN];
    return allSymbols
      .filter((symbol) => symbol.toLowerCase().includes(query.toLowerCase()))
      .map((symbol) => ({
        symbol,
        name: getMockCompanyName(symbol, symbol.endsWith('.BSE') || symbol.endsWith('.NSE') ? 'in' : 'us'),
      }));
  },
};
