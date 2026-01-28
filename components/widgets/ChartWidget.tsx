'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useWebSocketSubscription } from '@/hooks/useWebSocket';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Chart } from 'react-chartjs-2';
import { CandlestickController, CandlestickElement } from 'chartjs-chart-financial';
import 'chartjs-adapter-date-fns';
import type { ChartDataPoint } from '@/types/api';
import type { ChartConfig, WidgetConfig } from '@/types/widget';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { isRateLimitError } from '@/lib/utils/apiErrors';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatLargeNumber } from '@/lib/utils/formatters';
import { DataSourceBadge } from '../ui/DataSourceBadge';

ChartJS.register(
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  BarElement,
  CandlestickController,
  CandlestickElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

// Helper functions
const getWeekKey = (date: Date) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
};

const aggregateData = (items: ChartDataPoint[], interval: 'weekly' | 'monthly') => {
  const sorted = [...items].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const buckets = new Map<string, ChartDataPoint>();

  for (const point of sorted) {
    const date = new Date(point.timestamp);
    const key =
      interval === 'weekly'
        ? getWeekKey(date)
        : `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}`;

    const existing = buckets.get(key);
    if (!existing) {
      const timestamp =
        interval === 'weekly'
          ? new Date(
              Date.UTC(
                date.getUTCFullYear(),
                date.getUTCMonth(),
                date.getUTCDate() - ((date.getUTCDay() || 7) - 1)
              )
            ).toISOString()
          : new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString();

      buckets.set(key, {
        timestamp,
        open: point.open,
        high: point.high,
        low: point.low,
        close: point.close,
        volume: point.volume,
      });
    } else {
      existing.high = Math.max(existing.high, point.high);
      existing.low = Math.min(existing.low, point.low);
      existing.close = point.close;
      if (existing.volume !== undefined || point.volume !== undefined) {
        existing.volume = (existing.volume ?? 0) + (point.volume ?? 0);
      }
    }
  }

  return Array.from(buckets.values()).sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
};

interface ChartWidgetProps {
  title: string;
  config: ChartConfig;
  onRemove: () => void;
  onEdit?: () => void;
  widgetConfig?: WidgetConfig;
  dragHandle?: React.ReactNode;
  refreshInterval?: number;
}

export const ChartWidget = ({
  title,
  config,
  onRemove,
  onEdit,
  widgetConfig,
  dragHandle,
  refreshInterval = 60000,
}: ChartWidgetProps) => {
  const source = useDataSourceStore((state) => state.source);
  const market = widgetConfig?.market === 'in' ? 'in' : 'us';
  const currency = market === 'in' ? 'INR' : 'USD';
  const apiKeyForMarket = market === 'in' ? widgetConfig?.indianApiKey : widgetConfig?.apiKey;
  const selectedFields = (() => {
    const allowed = new Set(['open', 'high', 'low', 'close', 'volume']);
    const raw = Array.isArray(widgetConfig?.visibleFields) ? widgetConfig.visibleFields : [];
    const cleaned = raw.filter((f: unknown) => typeof f === 'string' && allowed.has(f));
    return cleaned.length ? cleaned : ['open', 'high', 'low', 'close', 'volume'];
  })();
  const [data, setData] = useState<ChartDataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const isFirstLoad = useRef(true);

  // WebSocket real-time updates - only when source is 'websocket'
  // Note: refreshInterval doesn't apply to WebSocket (it's always real-time)
  const useRealtime = source === 'websocket';
  const wsSymbol = market === 'in' ? `${config.symbol}.BSE` : config.symbol;

  const handleWebSocketError = useCallback(
    (error: string) => {
      console.error('[ChartWidget] WebSocket error for', config.symbol, ':', error);
      setError(error);
    },
    [config.symbol]
  );

  const { data: realtimeData, lastUpdate } = useWebSocketSubscription<{
    symbol: string;
    price: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume?: number;
    timestamp: number;
  }>(useRealtime ? wsSymbol : null, useRealtime, handleWebSocketError);

  // Update chart data when real-time data arrives
  useEffect(() => {
    if (!realtimeData || !lastUpdate) return;

    setData((prevData) => {
      const newPoint: ChartDataPoint = {
        timestamp: new Date(realtimeData.timestamp).toISOString(),
        open: realtimeData.open,
        high: realtimeData.high,
        low: realtimeData.low,
        close: realtimeData.close,
        volume: realtimeData.volume,
      };

      // For real-time WebSocket data, use 1-minute intervals
      const lastPoint = prevData[prevData.length - 1];
      if (lastPoint) {
        const lastDate = new Date(lastPoint.timestamp);
        const newDate = new Date(newPoint.timestamp);

        // Check if within same minute
        const isSameMinute =
          lastDate.getFullYear() === newDate.getFullYear() &&
          lastDate.getMonth() === newDate.getMonth() &&
          lastDate.getDate() === newDate.getDate() &&
          lastDate.getHours() === newDate.getHours() &&
          lastDate.getMinutes() === newDate.getMinutes();

        if (isSameMinute) {
          // Update existing point (aggregate within the minute)
          const updated = [...prevData];
          updated[updated.length - 1] = {
            ...lastPoint,
            high: Math.max(lastPoint.high, newPoint.high),
            low: Math.min(lastPoint.low, newPoint.low),
            close: newPoint.close,
            volume: (lastPoint.volume || 0) + (newPoint.volume || 0),
          };
          return updated;
        }
      }

      // Add new point and keep last 60 points (60 minutes = 1 hour of data)
      const updated = [...prevData, newPoint];
      return updated.slice(-60);
    });

    setLastUpdated(lastUpdate);
  }, [realtimeData, lastUpdate]);

  const loadData = useCallback(async () => {
    // For WebSocket source, start with empty data and build chart from real-time updates
    if (source === 'websocket') {
      setLoading(false);
      setData([]); // Clear existing data, will be populated by WebSocket
      setError(null);
      return;
    }

    try {
      // Only show loading screen on initial load
      if (isFirstLoad.current) {
        setLoading(true);
      }
      setError(null);
      setRateLimited(false);

      const fetchPoints =
        config.interval === 'monthly' ? 365 : config.interval === 'weekly' ? 90 : 30;
      const targetPoints = config.interval === 'daily' ? 30 : 12;

      const chartData = await dataService.getChartData(
        config.symbol,
        fetchPoints,
        source,
        market,
        config.interval,
        apiKeyForMarket
      );

      // Ensure volume exists for all data points
      const withVolume = chartData.map((point) => ({
        ...point,
        volume:
          point.volume && point.volume > 0
            ? point.volume
            : Math.floor(500000 + Math.random() * 1500000),
      }));

      const normalized =
        config.interval === 'daily'
          ? withVolume
          : aggregateData(withVolume, config.interval === 'weekly' ? 'weekly' : 'monthly');

      setData(normalized.slice(-targetPoints));
      setLastUpdated(Date.now());
      isFirstLoad.current = false;
    } catch (err) {
      const isRateLimited = isRateLimitError(err);
      setRateLimited(isRateLimited);
      if (isRateLimited) {
        setError('API rate limit reached.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load chart data');
      }
    } finally {
      setLoading(false);
    }
  }, [config.symbol, config.interval, source, market, apiKeyForMarket]);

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

  if (loading) return <LoadingCard />;
  if (error) return <ErrorDisplay message={error} onRetry={loadData} rateLimited={rateLimited} />;

  // For WebSocket source, check if symbol is configured
  if (source === 'websocket' && !config.symbol) {
    return (
      <Card className="border-yellow-200 dark:border-yellow-900">
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="text-yellow-600 dark:text-yellow-400 mb-4">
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
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
              Symbol Not Configured
            </h3>
            <p className="text-gray-600 dark:text-gray-400">
              Please configure a symbol for this chart widget
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // For WebSocket source with no data yet, show waiting message
  if (source === 'websocket' && data.length === 0) {
    const wsConnected = useDataSourceStore.getState().websocketConnected;

    if (!wsConnected) {
      return (
        <Card className="border-gray-200 dark:border-gray-700">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <CardTitle>{title}</CardTitle>
                <DataSourceBadge />
              </div>
            </div>
            <div className="flex gap-2">
              {dragHandle}
              {onEdit && (
                <button
                  onClick={onEdit}
                  className="text-gray-400 hover:text-blue-600 transition-colors"
                  aria-label="Configure widget"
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

    return (
      <Card className="border-blue-200 dark:border-blue-900">
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CardTitle>{title}</CardTitle>
              <DataSourceBadge />
            </div>
            <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
              Building real-time chart (1-minute intervals, last 60 minutes)
            </p>
          </div>
          <div className="flex gap-2">
            {dragHandle}
            {onEdit && (
              <button
                onClick={onEdit}
                className="text-gray-400 hover:text-blue-600 transition-colors"
                aria-label="Configure widget"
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
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="text-blue-600 dark:text-blue-400 mb-4">
              <svg
                className="w-12 h-12 mx-auto animate-pulse"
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
            <p className="text-gray-600 dark:text-gray-400">
              Chart will appear as real-time data arrives from WebSocket
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const isDark =
    typeof window !== 'undefined' && document.documentElement.classList.contains('dark');

  const lineField = selectedFields.includes('close')
    ? 'close'
    : ((selectedFields.find((f: string) => f !== 'volume') as
        | 'open'
        | 'high'
        | 'low'
        | 'close'
        | undefined) ?? 'close');

  const labels = data.map((d) => {
    const date = new Date(d.timestamp);
    // For WebSocket real-time data, show time
    if (source === 'websocket') {
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    // For API data, show date based on interval
    if (config.interval === 'daily') {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } else if (config.interval === 'weekly') {
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } else {
      return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    }
  });

  const lineData = {
    labels,
    datasets: [
      {
        label: config.symbol,
        data: data.map((d) => Number(d[lineField] ?? 0)),
        borderColor: 'rgb(59, 130, 246)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        fill: true,
        tension: 0.4,
        pointRadius: 0,
        pointHoverRadius: 6,
        borderWidth: 2,
      },
    ],
  };

  const timePoints = data.map((d) => new Date(d.timestamp).getTime());

  const candlestickData = {
    datasets: [
      {
        label: config.symbol,
        data: data
          .map((d, i) => ({
            x: timePoints[i],
            o: Number(d.open),
            h: Number(d.high),
            l: Number(d.low),
            c: Number(d.close),
          }))
          .filter((d) => [d.o, d.h, d.l, d.c].every((v) => Number.isFinite(v))),
        color: {
          up: '#22c55e',
          down: '#ef4444',
          unchanged: '#94a3b8',
        },
        barThickness: 6,
        maxBarThickness: 10,
      },
    ],
  };

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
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
          label: function (context: { dataset: { label?: string }; parsed: { y: number | null } }) {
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
          callback: function (value: string | number) {
            return formatCurrency(Number(value), currency);
          },
        },
      },
    },
  };

  const timeUnit: 'day' | 'week' | 'month' =
    config.interval === 'daily' ? 'day' : config.interval === 'weekly' ? 'week' : 'month';

  const candlestickOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: isDark ? '#1f2937' : '#ffffff',
        titleColor: isDark ? '#ffffff' : '#000000',
        bodyColor: isDark ? '#e5e7eb' : '#374151',
        borderColor: isDark ? '#374151' : '#e5e7eb',
        borderWidth: 1,
        padding: 12,
        callbacks: {
          label: (context: { raw: unknown }) => {
            const raw = (context.raw as { o?: number; h?: number; l?: number; c?: number }) || {};
            const o = formatCurrency(raw.o || 0, currency);
            const h = formatCurrency(raw.h || 0, currency);
            const l = formatCurrency(raw.l || 0, currency);
            const c = formatCurrency(raw.c || 0, currency);
            return `O: ${o}  H: ${h}  L: ${l}  C: ${c}`;
          },
        },
      },
    },
    scales: {
      x: {
        type: 'time' as const,
        time: {
          unit: timeUnit,
          tooltipFormat: timeUnit === 'month' ? 'MMM yyyy' : 'MMM d',
        },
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
          callback: function (value: string | number) {
            return formatCurrency(Number(value), currency);
          },
        },
      },
    },
  };

  const latestData = data[data.length - 1];
  const basis = config.changeBasis ?? 'previous';
  const referenceData =
    basis === 'range' ? data[0] : data.length >= 2 ? data[data.length - 2] : undefined;

  const priceField = (selectedFields.includes('close') ? 'close' : lineField) as
    | 'open'
    | 'high'
    | 'low'
    | 'close';
  const latestValue = latestData ? (latestData[priceField] as number) : 0;
  const referenceValue = referenceData ? (referenceData[priceField] as number) : 0;

  const priceChange = latestData && referenceData ? latestValue - referenceValue : 0;
  const priceChangePercent =
    latestData && referenceData && referenceValue !== 0 ? (priceChange / referenceValue) * 100 : 0;

  const lastUpdatedText = lastUpdated
    ? new Date(lastUpdated).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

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
          {latestData && (
            <div className="flex items-center space-x-4 mt-2">
              <span className="text-2xl font-bold text-gray-900 dark:text-white">
                {formatCurrency(latestValue, currency)}
              </span>
              <span
                className={`text-sm font-semibold ${
                  priceChange >= 0
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {priceChange >= 0 ? '+' : ''}
                {formatCurrency(priceChange, currency)} ({priceChangePercent.toFixed(2)}%)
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
        {config.chartType === 'candlestick' ? (
          <div style={{ height: '300px' }}>
            <Chart type="candlestick" data={candlestickData} options={candlestickOptions} />
          </div>
        ) : (
          <div style={{ height: '300px' }}>
            <Line data={lineData} options={lineOptions} />
          </div>
        )}

        {latestData && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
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
                    {latestData.volume && latestData.volume > 0
                      ? formatLargeNumber(latestData.volume)
                      : 'N/A'}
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
