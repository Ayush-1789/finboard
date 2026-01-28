'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useWebSocketMultiSubscription } from '@/hooks/useWebSocket';
import type { StockData } from '@/types/api';
import type { TableConfig, WidgetConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Input, Select } from '../ui/Input';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatPercentage, formatLargeNumber } from '@/lib/utils/formatters';
import { debounce } from '@/lib/utils/helpers';
import { DataSourceBadge } from '../ui/DataSourceBadge';

interface TableWidgetProps {
  title: string;
  config: TableConfig;
  onRemove: () => void;
  onEdit?: () => void;
  widgetConfig?: WidgetConfig;
  dragHandle?: React.ReactNode;
  refreshInterval?: number;
}

export const TableWidget = ({
  title,
  config,
  onRemove,
  onEdit,
  widgetConfig,
  dragHandle,
  refreshInterval = 60000,
}: TableWidgetProps) => {
  const source = useDataSourceStore((state) => state.source);
  const market = widgetConfig?.market === 'in' ? 'in' : 'us';
  const currency = market === 'in' ? 'INR' : 'USD';
  const apiKeyForMarket = market === 'in' ? widgetConfig?.indianApiKey : widgetConfig?.apiKey;
  const isSortable = widgetConfig?.sortable !== false;
  const isSearchEnabled = widgetConfig?.searchEnabled ?? config.searchEnabled;
  const isPaginationEnabled = widgetConfig?.pagination !== false;
  const [data, setData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const isFirstLoad = useRef(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterField, setFilterField] = useState<string>(config.fields?.[0] ?? 'symbol');
  const [filterValue, setFilterValue] = useState('');
  const [filterOperator, setFilterOperator] = useState<
    'contains' | 'equals' | 'startsWith' | 'endsWith' | 'eq' | 'lt' | 'gt'
  >('contains');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<keyof StockData>('symbol');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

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
    console.error(`[TableWidget] WebSocket error for ${symbol}:`, error);
    setError(error);
  }, []);

  const { dataMap: realtimeDataMap, lastUpdate } = useWebSocketMultiSubscription<StockData>(
    useRealtime ? symbols : [],
    useRealtime,
    handleWebSocketError
  );

  // Update table data when real-time data arrives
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

      // Set default symbols based on market
      const defaultSymbols =
        market === 'in'
          ? ['RELIANCE.BSE', 'TCS.BSE', 'INFY.BSE', 'HDFCBANK.BSE', 'ICICIBANK.BSE']
          : ['AAPL', 'GOOGL', 'MSFT', 'AMZN', 'TSLA'];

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

      const stocks = await dataService.getStockList(50, source, market, apiKeyForMarket);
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
  }, [source, market, apiKeyForMarket]);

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

  // Field type detection
  const numericFields = useMemo(
    () => [
      'price',
      'change',
      'changePercent',
      'volume',
      'open',
      'close',
      'high',
      'low',
      'marketCap',
    ],
    []
  );

  const isNumericField = (field: string) => numericFields.includes(field);

  // Get appropriate operators for the selected field
  const getOperatorsForField = (field: string) => {
    if (isNumericField(field)) {
      return [
        { value: 'eq', label: 'Equals (=)' },
        { value: 'gt', label: 'Greater than (>)' },
        { value: 'lt', label: 'Less than (<)' },
      ];
    } else {
      return [
        { value: 'contains', label: 'Contains' },
        { value: 'equals', label: 'Equals' },
        { value: 'startsWith', label: 'Starts with' },
        { value: 'endsWith', label: 'Ends with' },
      ];
    }
  };

  // Reset operator when field changes to appropriate default
  useEffect(() => {
    if (!config.filterEnabled) return;
    if (!Array.isArray(config.fields) || config.fields.length === 0) return;
    if (!config.fields.includes(filterField)) {
      setFilterField(config.fields[0]);
    }
  }, [config.filterEnabled, config.fields, filterField]);

  useEffect(() => {
    // Set default operator based on field type
    const isNumeric = numericFields.includes(filterField);
    if (isNumeric) {
      if (!['eq', 'lt', 'gt'].includes(filterOperator)) {
        setFilterOperator('eq');
      }
    } else {
      if (!['contains', 'equals', 'startsWith', 'endsWith'].includes(filterOperator)) {
        setFilterOperator('contains');
      }
    }
  }, [filterField, filterOperator, numericFields]);

  const filteredData = useMemo(() => {
    let result = data;

    const search = searchTerm.trim().toLowerCase();
    if (search) {
      result = result.filter(
        (stock) =>
          stock.symbol.toLowerCase().includes(search) || stock.name.toLowerCase().includes(search)
      );
    }

    if (config.filterEnabled) {
      const needle = filterValue.trim();
      if (needle && filterField) {
        result = result.filter((stock) => {
          const value = (stock as unknown as Record<string, unknown>)[filterField];
          if (value === undefined || value === null) return false;

          // Numeric comparison for numeric fields
          if (numericFields.includes(filterField)) {
            const numValue = Number(value);
            const numNeedle = Number(needle);
            if (isNaN(numValue) || isNaN(numNeedle)) return false;

            switch (filterOperator) {
              case 'eq':
                return numValue === numNeedle;
              case 'lt':
                return numValue < numNeedle;
              case 'gt':
                return numValue > numNeedle;
              default:
                return false;
            }
          }

          // String comparison for string fields
          const strValue = String(value).toLowerCase();
          const strNeedle = needle.toLowerCase();

          switch (filterOperator) {
            case 'contains':
              return strValue.includes(strNeedle);
            case 'equals':
              return strValue === strNeedle;
            case 'startsWith':
              return strValue.startsWith(strNeedle);
            case 'endsWith':
              return strValue.endsWith(strNeedle);
            default:
              return false;
          }
        });
      }
    }

    return result;
  }, [
    data,
    searchTerm,
    config.filterEnabled,
    filterField,
    filterValue,
    filterOperator,
    numericFields,
  ]);

  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];

      // Push undefined/null values to the end consistently
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDirection === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }

      const aNum = Number(aVal);
      const bNum = Number(bVal);
      if (isNaN(aNum) || isNaN(bNum)) return 0;
      return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
    });
  }, [filteredData, sortField, sortDirection]);

  const itemsPerPage = config.itemsPerPage || 10; // fallback to sensible default

  const paginatedData = useMemo(() => {
    if (!isPaginationEnabled) return sortedData;
    const startIndex = (currentPage - 1) * itemsPerPage;
    return sortedData.slice(startIndex, startIndex + itemsPerPage);
  }, [sortedData, currentPage, itemsPerPage, isPaginationEnabled]);

  const totalPages = isPaginationEnabled ? Math.ceil(sortedData.length / itemsPerPage) : 1;

  const handleSort = (field: keyof StockData) => {
    if (!isSortable) return;
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const debouncedSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearchTerm(value);
        setCurrentPage(1);
      }, 300),
    []
  );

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
        <div className="flex gap-2 items-center">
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
        {isSearchEnabled && (
          <div className="mb-4">
            <Input
              type="text"
              placeholder="Search by RIC or name..."
              onChange={(e) => debouncedSearch(e.target.value)}
            />
          </div>
        )}

        {config.filterEnabled && (
          <div className="mb-4 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Select
                value={filterField}
                onChange={(e) => {
                  setFilterField(e.target.value);
                  setCurrentPage(1);
                }}
                options={config.fields.map((field) => ({
                  value: field,
                  label:
                    field === 'symbol'
                      ? 'RIC'
                      : field === 'name'
                        ? 'Name'
                        : field === 'price'
                          ? 'Price'
                          : field === 'change'
                            ? 'Change'
                            : field === 'changePercent'
                              ? 'Change %'
                              : field === 'volume'
                                ? 'Volume'
                                : field.charAt(0).toUpperCase() + field.slice(1),
                }))}
              />
              <Select
                value={filterOperator}
                onChange={(e) =>
                  setFilterOperator(
                    e.target.value as
                      | 'contains'
                      | 'equals'
                      | 'startsWith'
                      | 'endsWith'
                      | 'eq'
                      | 'lt'
                      | 'gt'
                  )
                }
                options={getOperatorsForField(filterField)}
              />
              <Input
                type={isNumericField(filterField) ? 'number' : 'text'}
                placeholder={isNumericField(filterField) ? 'Enter number...' : 'Enter text...'}
                value={filterValue}
                onChange={(e) => {
                  setFilterValue(e.target.value);
                  setCurrentPage(1);
                }}
              />
              <button
                type="button"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                onClick={() => {
                  setFilterValue('');
                  setCurrentPage(1);
                }}
                disabled={!filterValue}
              >
                Clear
              </button>
            </div>
            {filterValue && (
              <div className="text-xs text-gray-500 dark:text-gray-400 px-1">
                Filtering: {config.fields.find((f) => f === filterField) || filterField}{' '}
                {getOperatorsForField(filterField)
                  .find((op) => op.value === filterOperator)
                  ?.label.toLowerCase()}{' '}
                &quot;{filterValue}&quot; • {sortedData.length} result
                {sortedData.length !== 1 ? 's' : ''}
              </div>
            )}
          </div>
        )}

        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <div className="inline-block min-w-full align-middle">
            <div className="overflow-hidden">
              <table className="min-w-full w-full">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700">
                    {config.fields.includes('symbol') && (
                      <th
                        className={`text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300 ${
                          isSortable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''
                        }`}
                        onClick={() => handleSort('symbol')}
                      >
                        <div className="flex items-center space-x-1">
                          <span>RIC</span>
                          {sortField === 'symbol' && (
                            <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                    )}
                    {config.fields.includes('name') && (
                      <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">
                        Name
                      </th>
                    )}
                    {config.fields.includes('price') && (
                      <th
                        className={`text-right py-3 px-4 font-semibold text-gray-700 dark:text-gray-300 ${
                          isSortable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''
                        }`}
                        onClick={() => handleSort('price')}
                      >
                        <div className="flex items-center justify-end space-x-1">
                          <span>Price</span>
                          {sortField === 'price' && (
                            <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                    )}
                    {config.fields.includes('change') && (
                      <th
                        className={`text-right py-3 px-4 font-semibold text-gray-700 dark:text-gray-300 ${
                          isSortable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''
                        }`}
                        onClick={() => handleSort('change')}
                      >
                        <div className="flex items-center justify-end space-x-1">
                          <span>Change</span>
                          {sortField === 'change' && (
                            <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                    )}
                    {config.fields.includes('changePercent') && (
                      <th
                        className={`text-right py-3 px-4 font-semibold text-gray-700 dark:text-gray-300 ${
                          isSortable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''
                        }`}
                        onClick={() => handleSort('changePercent')}
                      >
                        <div className="flex items-center justify-end space-x-1">
                          <span>Change %</span>
                          {sortField === 'changePercent' && (
                            <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                    )}
                    {config.fields.includes('volume') && (
                      <th
                        className={`text-right py-3 px-4 font-semibold text-gray-700 dark:text-gray-300 ${
                          isSortable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700' : ''
                        }`}
                        onClick={() => handleSort('volume')}
                      >
                        <div className="flex items-center justify-end space-x-1">
                          <span>Volume</span>
                          {sortField === 'volume' && (
                            <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </div>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((stock, index) => (
                    <tr
                      key={stock.symbol + index}
                      className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                    >
                      {config.fields.includes('symbol') && (
                        <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">
                          {stock.symbol}
                        </td>
                      )}
                      {config.fields.includes('name') && (
                        <td className="py-3 px-4 text-gray-600 dark:text-gray-400">{stock.name}</td>
                      )}
                      {config.fields.includes('price') && (
                        <td className="py-3 px-4 text-right font-medium text-gray-900 dark:text-white">
                          {formatCurrency(stock.price, currency)}
                        </td>
                      )}
                      {config.fields.includes('change') && (
                        <td
                          className={`py-3 px-4 text-right font-medium ${
                            stock.change >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatCurrency(stock.change, currency)}
                        </td>
                      )}
                      {config.fields.includes('changePercent') && (
                        <td
                          className={`py-3 px-4 text-right font-medium ${
                            stock.changePercent >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatPercentage(stock.changePercent)}
                        </td>
                      )}
                      {config.fields.includes('volume') && (
                        <td className="py-3 px-4 text-right text-gray-600 dark:text-gray-400">
                          {stock.volume ? formatLargeNumber(stock.volume) : '-'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {isPaginationEnabled && totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 text-center sm:text-left">
              Showing {(currentPage - 1) * config.itemsPerPage + 1} to{' '}
              {Math.min(currentPage * config.itemsPerPage, sortedData.length)} of{' '}
              {sortedData.length} results
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              >
                Previous
              </button>
              <span className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
