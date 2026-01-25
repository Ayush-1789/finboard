'use client';

import React, { useState, useEffect } from 'react';
import type { StockData } from '@/types/api';
import type { FinanceCardConfig, WidgetConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Notice } from '../ui/Notice';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatPercentage, formatLargeNumber } from '@/lib/utils/formatters';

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
  const fields = config.fields?.length
    ? config.fields
    : ['symbol', 'price', 'change', 'changePercent'];
  const [data, setData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  useEffect(() => {
    loadData();

    if (refreshInterval > 0) {
      const interval = setInterval(loadData, refreshInterval);
      return () => clearInterval(interval);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.cardType, refreshInterval, source, market]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);

      let stocks: StockData[];

      switch (config.cardType) {
        case 'gainers':
          stocks = await dataService.getTopGainers(source, market);
          break;
        case 'watchlist':
          stocks = await dataService.getStockList(5, source, market);
          break;
        case 'performance':
          stocks = await dataService.getTopGainers(source, market);
          break;
        case 'financial':
          stocks = await dataService.getStockList(3, source, market);
          break;
        default:
          stocks = await dataService.getStockList(5, source, market);
      }

      setData(stocks);
      setLastUpdated(Date.now());
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (rateLimited) {
        try {
          let fallback: StockData[];
          switch (config.cardType) {
            case 'gainers':
              fallback = await dataService.getTopGainers('mock', market);
              break;
            case 'watchlist':
              fallback = await dataService.getStockList(5, 'mock', market);
              break;
            case 'performance':
              fallback = await dataService.getTopGainers('mock', market);
              break;
            case 'financial':
              fallback = await dataService.getStockList(3, 'mock', market);
              break;
            default:
              fallback = await dataService.getStockList(5, 'mock', market);
          }
          setData(fallback);
          setLastUpdated(Date.now());
        } catch {
          setError('Failed to load demo data');
        }
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      }
    } finally {
      setLoading(false);
    }
  };

  const lastUpdatedText = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  if (loading) return <LoadingCard />;
  if (error && !rateLimited) return <ErrorDisplay message={error} onRetry={loadData} />;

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
          <CardTitle>{title}</CardTitle>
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
        {rateLimited && (
          <Notice
            tone="info"
            title="Using demo data"
            description="API rate limit reached. Showing demo data instead. Your real data will load on the next refresh."
            className="mb-4"
          />
        )}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.map((stock, index) => renderStockCard(stock, index))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
