'use client';

import React, { useState, useEffect, useMemo } from 'react';
import type { StockData } from '@/types/api';
import type { TableConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Notice } from '../ui/Notice';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Input } from '../ui/Input';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatPercentage, formatLargeNumber } from '@/lib/utils/formatters';
import { debounce } from '@/lib/utils/helpers';

interface TableWidgetProps {
  title: string;
  config: TableConfig;
  onRemove: () => void;
  onEdit?: () => void;
  widgetConfig?: any;
  dragHandle?: React.ReactNode;
  refreshInterval?: number;
}

export const TableWidget = ({ title, config, onRemove, onEdit, widgetConfig, dragHandle, refreshInterval = 60000 }: TableWidgetProps) => {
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
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<keyof StockData>('symbol');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    loadData();
    if (refreshInterval > 0) {
      const interval = setInterval(loadData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [source, refreshInterval, market]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);
      const stocks = await dataService.getStockList(50, source, market);
      setData(stocks);
    } catch (err) {
      const rateLimited = isRateLimitError(err);
      setRateLimited(rateLimited);
      if (rateLimited) {
        const fallback = await dataService.getStockList(50, 'mock', market);
        setData(fallback);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredData = useMemo(() => {
    return data.filter((stock) =>
      stock.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
      stock.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [data, searchTerm]);

  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      
      if (aVal === undefined || bVal === undefined) return 0;
      
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDirection === 'asc' 
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      }
      
      return sortDirection === 'asc' 
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number);
    });
  }, [filteredData, sortField, sortDirection]);

  const paginatedData = useMemo(() => {
    if (!isPaginationEnabled) return sortedData;
    const startIndex = (currentPage - 1) * config.itemsPerPage;
    return sortedData.slice(startIndex, startIndex + config.itemsPerPage);
  }, [sortedData, currentPage, config.itemsPerPage, isPaginationEnabled]);

  const totalPages = isPaginationEnabled ? Math.ceil(sortedData.length / config.itemsPerPage) : 1;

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
    () => debounce((value: string) => {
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
        <CardTitle>{title}</CardTitle>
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
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          )}
          <button
            onClick={onRemove}
            className="text-gray-400 hover:text-red-600 transition-colors"
            aria-label="Remove widget"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {rateLimited && (
          <Notice
            tone="warning"
            title="API request queued"
            description="Alpha Vantage limits 1 request/second. Requests are queued automatically - data will load shortly."
            className="mb-4"
          />
        )}
        {isSearchEnabled && (
          <div className="mb-4">
            <Input
              type="text"
              placeholder="Search by symbol or name..."
              onChange={(e) => debouncedSearch(e.target.value)}
            />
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
                      <span>Symbol</span>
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
                    <td className="py-3 px-4 text-gray-600 dark:text-gray-400">
                      {stock.name}
                    </td>
                  )}
                  {config.fields.includes('price') && (
                    <td className="py-3 px-4 text-right font-medium text-gray-900 dark:text-white">
                      {formatCurrency(stock.price, currency)}
                    </td>
                  )}
                  {config.fields.includes('change') && (
                    <td className={`py-3 px-4 text-right font-medium ${
                      stock.change >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      {formatCurrency(stock.change, currency)}
                    </td>
                  )}
                  {config.fields.includes('changePercent') && (
                    <td className={`py-3 px-4 text-right font-medium ${
                      stock.changePercent >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                    }`}>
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
              Showing {((currentPage - 1) * config.itemsPerPage) + 1} to{' '}
              {Math.min(currentPage * config.itemsPerPage, sortedData.length)} of{' '}
              {sortedData.length} results
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 rounded bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
              >
                Previous
              </button>
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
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
