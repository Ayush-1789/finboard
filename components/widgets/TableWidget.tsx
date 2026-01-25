'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { StockData } from '@/types/api';
import type { TableConfig, WidgetConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Notice } from '../ui/Notice';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Input, Select } from '../ui/Input';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatPercentage, formatLargeNumber } from '@/lib/utils/formatters';
import { debounce } from '@/lib/utils/helpers';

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
  const isSortable = widgetConfig?.sortable !== false;
  const isSearchEnabled = widgetConfig?.searchEnabled ?? config.searchEnabled;
  const isPaginationEnabled = widgetConfig?.pagination !== false;
  const [data, setData] = useState<StockData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterField, setFilterField] = useState<string>(config.fields?.[0] ?? 'symbol');
  const [filterValue, setFilterValue] = useState('');
  const [filterOperator, setFilterOperator] = useState<
    'contains' | 'equals' | 'startsWith' | 'endsWith' | 'eq' | 'lt' | 'gt'
  >('contains');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<keyof StockData>('symbol');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    loadData();
    if (refreshInterval > 0) {
      const interval = setInterval(loadData, refreshInterval);
      return () => clearInterval(interval);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, refreshInterval, market]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);
      const stocks = await dataService.getStockList(50, source, market);
      setData(stocks);
      setLastUpdated(Date.now());
    } catch (err) {
      const rateLimited = isRateLimitError(err);
      setRateLimited(rateLimited);
      if (rateLimited) {
        const fallback = await dataService.getStockList(50, 'mock', market);
        setData(fallback);
        setLastUpdated(Date.now());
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
  if (error && !rateLimited) return <ErrorDisplay message={error} onRetry={loadData} />;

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
        {rateLimited && (
          <Notice
            tone="info"
            title="Using demo data"
            description="API rate limit reached. Showing demo data instead. Your real data will load on the next refresh."
            className="mb-4"
          />
        )}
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

        <div className="overflow-x-auto">
          <table className="w-full">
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
                      {sortField === 'symbol' && <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>}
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
                      {sortField === 'price' && <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>}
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
                      {sortField === 'change' && <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>}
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
                      {sortField === 'volume' && <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>}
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

        {isPaginationEnabled && totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div className="text-sm text-gray-600 dark:text-gray-400">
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
              <span className="text-sm text-gray-600 dark:text-gray-400">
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
