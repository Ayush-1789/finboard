'use client';

import React, { useState, useEffect } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { ChartDataPoint } from '@/types/api';
import type { ChartConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Notice } from '../ui/Notice';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatLargeNumber } from '@/lib/utils/formatters';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface ChartWidgetProps {
  title: string;
  config: ChartConfig;
  onRemove: () => void;
  onEdit?: () => void;
  widgetConfig?: any;
  dragHandle?: React.ReactNode;
  refreshInterval?: number;
}

export const ChartWidget = ({ title, config, onRemove, onEdit, widgetConfig, dragHandle, refreshInterval = 60000 }: ChartWidgetProps) => {
  const source = useDataSourceStore((state) => state.source);
  const market = widgetConfig?.market === 'in' ? 'in' : 'us';
  const currency = market === 'in' ? 'INR' : 'USD';
  const selectedFields = (() => {
    const allowed = new Set(['open', 'high', 'low', 'close', 'volume']);
    const raw = Array.isArray(widgetConfig?.visibleFields) ? widgetConfig.visibleFields : [];
    const cleaned = raw.filter((f: any) => typeof f === 'string' && allowed.has(f));
    return cleaned.length ? cleaned : ['open', 'high', 'low', 'close', 'volume'];
  })();
  const [data, setData] = useState<ChartDataPoint[]>([]);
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
  }, [config.symbol, config.interval, refreshInterval, source, market]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      setRateLimited(false);
      
      const points = config.interval === 'daily' ? 30 : config.interval === 'weekly' ? 52 : 12;
      const chartData = await dataService.getChartData(config.symbol, points, source, market);
      
      setData(chartData);
      setLastUpdated(Date.now());
    } catch (err) {
      const rateLimited = isRateLimitError(err);
      setRateLimited(rateLimited);
      if (rateLimited) {
        const points = config.interval === 'daily' ? 30 : config.interval === 'weekly' ? 52 : 12;
        const fallback = await dataService.getChartData(config.symbol, points, 'mock', market);
        setData(fallback);
        setLastUpdated(Date.now());
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load chart data');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <LoadingCard />;
  if (error && !rateLimited) return <ErrorDisplay message={error} onRetry={loadData} />;

  const isDark = typeof window !== 'undefined' && document.documentElement.classList.contains('dark');

  const lineField = selectedFields.includes('close')
    ? 'close'
    : (selectedFields.find((f: string) => f !== 'volume') as 'open' | 'high' | 'low' | 'close' | undefined) ?? 'close';

  const chartData = {
    labels: data.map((d) => {
      const date = new Date(d.timestamp);
      if (config.interval === 'daily') {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      } else if (config.interval === 'weekly') {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      } else {
        return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      }
    }),
    datasets: config.chartType === 'line'
      ? [
          {
            label: config.symbol,
            data: data.map((d) => (d as any)[lineField] as number),
            borderColor: 'rgb(59, 130, 246)',
            backgroundColor: 'rgba(59, 130, 246, 0.1)',
            fill: true,
            tension: 0.4,
            pointRadius: 0,
            pointHoverRadius: 6,
            borderWidth: 2,
          },
        ]
      : [
          ...(selectedFields.includes('open')
            ? [
                {
                  label: 'Open',
                  data: data.map((d) => d.open),
                  borderColor: 'rgb(148, 163, 184)',
                  backgroundColor: 'rgba(148, 163, 184, 0.35)',
                },
              ]
            : []),
          {
            label: 'High',
            data: data.map((d) => d.high),
            borderColor: 'rgb(34, 197, 94)',
            backgroundColor: 'rgba(34, 197, 94, 0.5)',
          },
          {
            label: 'Low',
            data: data.map((d) => d.low),
            borderColor: 'rgb(239, 68, 68)',
            backgroundColor: 'rgba(239, 68, 68, 0.5)',
          },
          {
            label: 'Close',
            data: data.map((d) => d.close),
            borderColor: 'rgb(59, 130, 246)',
            backgroundColor: 'rgba(59, 130, 246, 0.5)',
          },
        ].filter((ds: any) => {
          const label = String(ds?.label || '').toLowerCase();
          if (label === 'open') return selectedFields.includes('open');
          if (label === 'high') return selectedFields.includes('high');
          if (label === 'low') return selectedFields.includes('low');
          if (label === 'close') return selectedFields.includes('close');
          return true;
        }),
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: config.chartType === 'candlestick',
        position: 'top' as const,
        labels: {
          color: isDark ? '#e5e7eb' : '#374151',
          font: {
            size: 12,
          },
        },
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: isDark ? '#1f2937' : '#ffffff',
        titleColor: isDark ? '#ffffff' : '#000000',
        bodyColor: isDark ? '#e5e7eb' : '#374151',
        borderColor: isDark ? '#374151' : '#e5e7eb',
        borderWidth: 1,
        padding: 12,
        displayColors: true,
        callbacks: {
          label: function (context: any) {
            let label = context.dataset.label || '';
            if (label) {
              label += ': ';
            }
            if (context.parsed.y !== null) {
              label += formatCurrency(context.parsed.y, currency);
            }
            return label;
          },
        },
      },
    },
    scales: {
      x: {
        grid: {
          display: false,
          color: isDark ? '#374151' : '#e5e7eb',
        },
        ticks: {
          color: isDark ? '#9ca3af' : '#6b7280',
          maxRotation: 45,
          minRotation: 0,
        },
      },
      y: {
        grid: {
          color: isDark ? '#374151' : '#e5e7eb',
        },
        ticks: {
          color: isDark ? '#9ca3af' : '#6b7280',
          callback: function (value: any) {
            return formatCurrency(value, currency);
          },
        },
      },
    },
  };

  const latestData = data[data.length - 1];
  const basis = config.changeBasis ?? 'previous';
  const referenceData =
    basis === 'range'
      ? data[0]
      : data.length >= 2
        ? data[data.length - 2]
        : undefined;

  const priceField = (selectedFields.includes('close') ? 'close' : lineField) as 'open' | 'high' | 'low' | 'close';
  const latestValue = latestData ? (latestData as any)[priceField] as number : 0;
  const referenceValue = referenceData ? (referenceData as any)[priceField] as number : 0;

  const priceChange = latestData && referenceData ? latestValue - referenceValue : 0;
  const priceChangePercent = latestData && referenceData && referenceValue !== 0
    ? (priceChange / referenceValue) * 100
    : 0;

  const lastUpdatedText = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—';

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span>Last updated: {lastUpdatedText}</span>
            {refreshInterval === 0 && <span>Auto-refresh off</span>}
          </div>
          {latestData && (
            <div className="flex items-center space-x-4 mt-2">
              <span className="text-2xl font-bold text-gray-900 dark:text-white">
                {formatCurrency(latestValue, currency)}
              </span>
              <span
                className={`text-sm font-semibold ${
                  priceChange >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {priceChange >= 0 ? '+' : ''}{formatCurrency(priceChange, currency)} ({priceChangePercent.toFixed(2)}%)
              </span>
            </div>
          )}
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
        <div style={{ height: '300px' }}>
          <Line data={chartData} options={options} />
        </div>
        
        {latestData && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {selectedFields.includes('open') && (
                <div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">Open</div>
                  <div className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(latestData.open, currency)}
                  </div>
                </div>
              )}
              {selectedFields.includes('high') && (
                <div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">High</div>
                  <div className="font-semibold text-green-600 dark:text-green-400">
                    {formatCurrency(latestData.high, currency)}
                  </div>
                </div>
              )}
              {selectedFields.includes('low') && (
                <div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">Low</div>
                  <div className="font-semibold text-red-600 dark:text-red-400">
                    {formatCurrency(latestData.low, currency)}
                  </div>
                </div>
              )}
              {selectedFields.includes('close') && (
                <div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">Close</div>
                  <div className="font-semibold text-gray-900 dark:text-white">
                    {formatCurrency(latestData.close, currency)}
                  </div>
                </div>
              )}
              {selectedFields.includes('volume') && (
                <div>
                  <div className="text-sm text-gray-500 dark:text-gray-400">Volume</div>
                  <div className="font-semibold text-gray-900 dark:text-white">
                    {latestData.volume !== undefined ? formatLargeNumber(latestData.volume) : '-'}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
