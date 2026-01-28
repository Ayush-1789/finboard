'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useWebSocketMultiSubscription } from '@/hooks/useWebSocket';
import type { StockData } from '@/types/api';
import type { FinanceCardConfig, WidgetConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatPercentage, formatLargeNumber } from '@/lib/utils/formatters';
import { DataSourceBadge } from '../ui/DataSourceBadge';

interface FinanceCardWidgetProps {
  title: string;
  config: FinanceCardConfig;
  onRemove: () => void;
  onEdit?: () => void;
  widgetConfig?: WidgetConfig;
  dragHandle?: React.ReactNode;
  refreshInterval?: number;
}

export const FinanceCardWidget = ({
  title,
  config,
  onRemove,
  onEdit,
  widgetConfig,
  dragHandle,
  refreshInterval = 60000,
}: FinanceCardWidgetProps) => {
  const source = useDataSourceStore((state) => state.source);
  const market = widgetConfig?.market === 'in' ? 'in' : 'us';
  const currency = market === 'in' ? 'INR' : 'USD';
  const apiKeyForMarket = market === 'in' ? widgetConfig?.indianApiKey : widgetConfig?.apiKey;
  const fields = config.fields?.length
    ? config.fields
    : ['symbol', 'price', 'change', 'changePercent'];
  const [data, setData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const isFirstLoad = useRef(true);

  // WebSocket real-time updates - only when source is 'websocket'
  // Note: refreshInterval doesn't apply to WebSocket (it's always real-time)
  const useRealtime = source === 'websocket';

  // Use a stable reference for symbols to prevent unnecessary resubscriptions
  const symbolsRef = useRef<string[]>([]);
  const symbols = useMemo(() => {
    const newSymbols = data.map((stock) => stock.symbol);
    const symbolsStr = newSymbols.join(',');
    const prevSymbolsStr = symbolsRef.current.join(',');

    // Only update if symbols actually changed
    if (symbolsStr !== prevSymbolsStr) {
      symbolsRef.current = newSymbols;
    }

    return symbolsRef.current;
  }, [data]);

  const handleWebSocketError = useCallback((symbol: string, error: string) => {
    console.error(`[FinanceCardWidget] WebSocket error for ${symbol}:`, error);
    setError(error);
  }, []);

  const { dataMap: realtimeDataMap, lastUpdate } = useWebSocketMultiSubscription<StockData>(
    useRealtime ? symbols : [],
    useRealtime,
    handleWebSocketError
  );

  // Update card data when real-time data arrives
  useEffect(() => {
    if (!lastUpdate || realtimeDataMap.size === 0) return;

    setData((prevData) => {
      return prevData.map((stock) => {
        const realtimeData = realtimeDataMap.get(stock.symbol);
        return realtimeData ? { ...stock, ...realtimeData } : stock;
      });
    });

    setLastUpdated(lastUpdate);
  }, [realtimeDataMap, lastUpdate]);

  const loadData = useCallback(async () => {
    // For WebSocket source, set up default symbols to subscribe to
    if (source === 'websocket') {
      setLoading(false);
      setError(null);

      // Set default symbols based on market and card type
      let defaultSymbols: string[];

      if (market === 'in') {
        defaultSymbols = ['RELIANCE.BSE', 'TCS.BSE', 'INFY.BSE', 'HDFCBANK.BSE', 'ICICIBANK.BSE'];
      } else {
        defaultSymbols = ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA'];
      }

      // Limit based on card type
      const limit = config.cardType === 'financial' ? 3 : 5;
      defaultSymbols = defaultSymbols.slice(0, limit);

      // Create placeholder data with symbols so WebSocket can subscribe
      const placeholderData = defaultSymbols.map((symbol) => ({
        symbol,
        name: symbol.replace(/\.(BSE|NSE)$/, ''),
        price: 0,
        change: 0,
        changePercent: 0,
        volume: 0,
        high: 0,
        low: 0,
        open: 0,
        close: 0,
      }));

      setData(placeholderData);
      return;
    }

    try {
      // Only show loading screen on initial load
      if (isFirstLoad.current) {
        setLoading(true);
      }
      setError(null);
      setRateLimited(false);

      let stocks: StockData[];

      switch (config.cardType) {
        case 'gainers':
          stocks = await dataService.getTopGainers(source, market, apiKeyForMarket);
          break;
        case 'watchlist':
          stocks = await dataService.getStockList(5, source, market, apiKeyForMarket);
          break;
        case 'performance':
          stocks = await dataService.getTopGainers(source, market, apiKeyForMarket);
          break;
        case 'financial':
          stocks = await dataService.getStockList(3, source, market, apiKeyForMarket);
          break;
        default:
          stocks = await dataService.getStockList(5, source, market, apiKeyForMarket);
      }

      setData(stocks);
      setLastUpdated(Date.now());
      isFirstLoad.current = false;
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (isRateLimited) {
        setError('API rate limit reached.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      }
    } finally {
      setLoading(false);
    }
  }, [config.cardType, source, market, apiKeyForMarket]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-refresh for API sources (not WebSocket)
  useEffect(() => {
    if (source === 'websocket' || refreshInterval === 0) return;

    const interval = setInterval(() => {
      loadData();
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [source, refreshInterval, loadData]);

  const lastUpdatedText = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  if (loading) return <LoadingCard />;
  if (error) return <ErrorDisplay message={error} onRetry={loadData} rateLimited={rateLimited} />;

  // For WebSocket source, check if connected
  if (source === 'websocket') {
    const wsConnected = useDataSourceStore.getState().websocketConnected;

    // Show disconnected message if not connected and data has zero values (placeholder data)
    if (!wsConnected && data.length > 0 && data.every((stock) => stock.price === 0)) {
      return (
        <Card className="border-gray-200 dark:border-gray-700">
          <CardContent>
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="text-gray-400 dark:text-gray-500 mb-4">
                <svg
                  className="w-12 h-12 mx-auto"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                WebSocket Disconnected
              </h3>
              <p className="text-gray-600 dark:text-gray-400">
                Connect to WebSocket in the header to receive live data
              </p>
            </div>
          </CardContent>
        </Card>
      );
    }

    // Show waiting message if no data at all
    if (data.length === 0) {
      return (
        <Card className="border-blue-200 dark:border-blue-900">
          <CardContent>
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="text-blue-600 dark:text-blue-400 mb-4">
                <svg
                  className="w-12 h-12 mx-auto"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Waiting for Data
              </h3>
              <p className="text-gray-600 dark:text-gray-400">Waiting for WebSocket data...</p>
            </div>
          </CardContent>
        </Card>
      );
    }
  }

  const renderStockCard = (stock: StockData, index: number) => (
    <div
      key={stock.symbol + index}
      className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
    >
      <div className="flex items-start justify-between mb-2">
        <div>
          {fields.includes('symbol') && (
            <h4 className="font-semibold text-gray-900 dark:text-white">{stock.symbol}</h4>
          )}
          {fields.includes('name') && (
            <p className="text-sm text-gray-600 dark:text-gray-400">{stock.name}</p>
          )}
        </div>
        <div className="text-right">
          {fields.includes('price') && (
            <div className="font-semibold text-gray-900 dark:text-white">
              {formatCurrency(stock.price, currency)}
            </div>
          )}
          {fields.includes('change') && (
            <div
              className={`text-sm font-medium ${
                stock.change >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatCurrency(stock.change, currency)}
            </div>
          )}
          {fields.includes('changePercent') && (
            <div
              className={`text-sm font-medium ${
                stock.changePercent >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatPercentage(stock.changePercent)}
            </div>
          )}
        </div>
      </div>

      {(fields.includes('volume') || fields.includes('high') || fields.includes('low')) && (
        <div className="grid grid-cols-2 gap-2 text-sm">
          {fields.includes('volume') && stock.volume !== undefined && (
            <div>
              <span className="text-gray-500 dark:text-gray-400">Volume: </span>
              <span className="text-gray-900 dark:text-white font-medium">
                {formatLargeNumber(stock.volume)}
              </span>
            </div>
          )}
          {fields.includes('high') && stock.high !== undefined && (
            <div>
              <span className="text-gray-500 dark:text-gray-400">High: </span>
              <span className="text-gray-900 dark:text-white font-medium">
                {formatCurrency(stock.high, currency)}
              </span>
            </div>
          )}
          {fields.includes('low') && stock.low !== undefined && (
            <div>
              <span className="text-gray-500 dark:text-gray-400">Low: </span>
              <span className="text-gray-900 dark:text-white font-medium">
                {formatCurrency(stock.low, currency)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CardTitle>{title}</CardTitle>
            <DataSourceBadge />
          </div>
          {widgetConfig?.description && (
            <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
              {widgetConfig.description}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span>Last updated: {lastUpdatedText}</span>
            {refreshInterval === 0 && <span>Auto-refresh off</span>}
          </div>
        </div>
        <div className="flex gap-2">
          {dragHandle}
          {onEdit && (
            <button
              onClick={onEdit}
              className="text-gray-400 hover:text-blue-600 transition-colors"
              aria-label="Configure widget"
              title="Configure widget"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          )}
          <button
            onClick={onRemove}
            className="text-gray-400 hover:text-red-600 transition-colors"
            aria-label="Remove widget"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {config.layout === 'single' && data.length > 0 && (
          <div className="p-6 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg text-white">
            <div className="flex items-start justify-between mb-4">
              <div>
                {fields.includes('symbol') && (
                  <h3 className="text-3xl font-bold">{data[0].symbol}</h3>
                )}
                {fields.includes('name') && <p className="text-blue-100">{data[0].name}</p>}
              </div>
              {(fields.includes('change') || fields.includes('changePercent')) && (
                <div
                  className={`px-3 py-1 rounded-full text-sm font-semibold ${
                    data[0].changePercent >= 0 ? 'bg-green-500' : 'bg-red-500'
                  }`}
                >
                  {fields.includes('changePercent')
                    ? formatPercentage(data[0].changePercent)
                    : formatCurrency(data[0].change, currency)}
                </div>
              )}
            </div>
            {fields.includes('price') && (
              <div className="text-4xl font-bold mb-4">
                {formatCurrency(data[0].price, currency)}
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 text-sm">
              {fields.includes('high') && data[0].high !== undefined && (
                <div>
                  <div className="text-blue-200">High</div>
                  <div className="font-semibold">{formatCurrency(data[0].high, currency)}</div>
                </div>
              )}
              {fields.includes('low') && data[0].low !== undefined && (
                <div>
                  <div className="text-blue-200">Low</div>
                  <div className="font-semibold">{formatCurrency(data[0].low, currency)}</div>
                </div>
              )}
              {fields.includes('volume') && data[0].volume !== undefined && (
                <div>
                  <div className="text-blue-200">Volume</div>
                  <div className="font-semibold">{formatLargeNumber(data[0].volume)}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {config.layout === 'list' && (
          <div className="space-y-3">
            {data.map((stock, index) => renderStockCard(stock, index))}
          </div>
        )}

        {config.layout === 'grid' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.map((stock, index) => renderStockCard(stock, index))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
