'use client';

import { useState, useEffect, useCallback } from 'react';
import type { StockData, ChartDataPoint } from '@/types/api';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import type { Market } from '@/types/widget';

interface UseStockDataOptions {
  market?: Market;
  refreshInterval?: number;
  count?: number;
}

interface UseStockDataResult {
  data: StockData[];
  loading: boolean;
  error: string | null;
  rateLimited: boolean;
  lastUpdated: number | null;
  refetch: () => Promise<void>;
}

/**
 * Custom hook for fetching stock list data with automatic refresh,
 * error handling, and rate limit fallback.
 */
export function useStockData(options: UseStockDataOptions = {}): UseStockDataResult {
  const { market = 'us', refreshInterval = 60000, count = 50 } = options;
  const source = useDataSourceStore((state) => state.source);

  const [data, setData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);
      const stocks = await dataService.getStockList(count, source, market);
      setData(stocks);
      setLastUpdated(Date.now());
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (isRateLimited) {
        // Fallback to mock data on rate limit
        try {
          const fallback = await dataService.getStockList(count, 'mock', market);
          setData(fallback);
          setLastUpdated(Date.now());
        } catch (fallbackErr) {
          setRateLimited(false);
          setError(
            fallbackErr instanceof Error
              ? `Mock fallback failed: ${fallbackErr.message}`
              : 'Failed to load mock data'
          );
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      }
    } finally {
      setLoading(false);
    }
  }, [source, market, count]);

  useEffect(() => {
    fetchData();
    if (refreshInterval > 0) {
      const interval = setInterval(fetchData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [fetchData, refreshInterval]);

  return { data, loading, error, rateLimited, lastUpdated, refetch: fetchData };
}

interface UseChartDataOptions {
  symbol: string;
  market?: Market;
  points?: number;
  refreshInterval?: number;
}

interface UseChartDataResult {
  data: ChartDataPoint[];
  loading: boolean;
  error: string | null;
  rateLimited: boolean;
  lastUpdated: number | null;
  refetch: () => Promise<void>;
}

/**
 * Custom hook for fetching chart data for a specific symbol with automatic refresh.
 */
export function useChartData(options: UseChartDataOptions): UseChartDataResult {
  const { symbol, market = 'us', points = 50, refreshInterval = 300000 } = options;
  const source = useDataSourceStore((state) => state.source);

  const [data, setData] = useState<ChartDataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    if (!symbol) {
      setLoading(false);
      setData([]);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);
      const chartData = await dataService.getChartData(symbol, points, source, market, 'daily');
      setData(chartData);
      setLastUpdated(Date.now());
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (isRateLimited) {
        const fallback = await dataService.getChartData(symbol, points, 'mock', market, 'daily');
        setData(fallback);
        setLastUpdated(Date.now());
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load chart data');
      }
    } finally {
      setLoading(false);
    }
  }, [symbol, source, market, points]);

  useEffect(() => {
    fetchData();
    if (refreshInterval > 0) {
      const interval = setInterval(fetchData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [fetchData, refreshInterval]);

  return { data, loading, error, rateLimited, lastUpdated, refetch: fetchData };
}

interface UseTopMoversOptions {
  type: 'gainers' | 'losers' | 'both';
  market?: Market;
  refreshInterval?: number;
}

interface UseTopMoversResult {
  gainers: StockData[];
  losers: StockData[];
  loading: boolean;
  error: string | null;
  rateLimited: boolean;
  lastUpdated: number | null;
  refetch: () => Promise<void>;
}

/**
 * Custom hook for fetching top gainers and/or losers.
 */
export function useTopMovers(options: UseTopMoversOptions): UseTopMoversResult {
  const { type = 'both', market = 'us', refreshInterval = 60000 } = options;
  const source = useDataSourceStore((state) => state.source);

  const [gainers, setGainers] = useState<StockData[]>([]);
  const [losers, setLosers] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);

      const promises: Promise<StockData[]>[] = [];
      if (type === 'gainers' || type === 'both') {
        promises.push(dataService.getTopGainers(source, market));
      }
      if (type === 'losers' || type === 'both') {
        promises.push(dataService.getTopLosers(source, market));
      }

      const results = await Promise.all(promises);
      if (type === 'both') {
        setGainers(results[0] || []);
        setLosers(results[1] || []);
      } else if (type === 'gainers') {
        setGainers(results[0] || []);
      } else {
        setLosers(results[0] || []);
      }
      setLastUpdated(Date.now());
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (isRateLimited) {
        // Fallback to mock
        if (type === 'gainers' || type === 'both') {
          const fallbackGainers = await dataService.getTopGainers('mock', market);
          setGainers(fallbackGainers);
        }
        if (type === 'losers' || type === 'both') {
          const fallbackLosers = await dataService.getTopLosers('mock', market);
          setLosers(fallbackLosers);
        }
        setLastUpdated(Date.now());
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load movers');
      }
    } finally {
      setLoading(false);
    }
  }, [type, source, market]);

  useEffect(() => {
    fetchData();
    if (refreshInterval > 0) {
      const interval = setInterval(fetchData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [fetchData, refreshInterval]);

  return { gainers, losers, loading, error, rateLimited, lastUpdated, refetch: fetchData };
}
