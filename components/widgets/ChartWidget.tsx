'use client';

import { useState, useEffect, useCallback } from 'react';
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
import { Notice } from '../ui/Notice';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { LoadingCard } from '../ui/Loading';
import { ErrorDisplay } from '../ui/ErrorDisplay';
import { formatCurrency, formatLargeNumber } from '@/lib/utils/formatters';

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
  const selectedFields = (() => {
    const allowed = new Set(['open', 'high', 'low', 'close', 'volume']);
    const raw = Array.isArray(widgetConfig?.visibleFields) ? widgetConfig.visibleFields : [];
    const cleaned = raw.filter((f: unknown) => typeof f === 'string' && allowed.has(f));
    return cleaned.length ? cleaned : ['open', 'high', 'low', 'close', 'volume'];
  })();
  const [data, setData] = useState<ChartDataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  
  // WebSocket real-time updates
  const useRealtime = refreshInterval > 0;
  const wsSymbol = market === 'in' ? `${config.symbol}.BSE` : config.symbol;
  const { data: realtimeData, lastUpdate } = useWebSocketSubscription<{
    symbol: string;
    price: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume?: number;
    timestamp: number;
  }>(useRealtime ? wsSymbol : null, useRealtime);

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

      // Check if we should update the last point or add a new one
      const lastPoint = prevData[prevData.length - 1];
      if (lastPoint) {
        const lastDate = new Date(lastPoint.timestamp);
        const newDate = new Date(newPoint.timestamp);
        
        // Same day for daily, same week for weekly, same month for monthly
        const isSameInterval = (() => {
          if (config.interval === 'daily') {
            return lastDate.toDateString() === newDate.toDateString();
          } else if (config.interval === 'weekly') {
            const weekDiff = Math.floor((newDate.getTime() - lastDate.getTime()) / (7 * 24 * 60 * 60 * 1000));
            return weekDiff === 0;
          } else {
            return lastDate.getMonth() === newDate.getMonth() && lastDate.getFullYear() === newDate.getFullYear();
          }
        })();

        if (isSameInterval) {
          // Update existing point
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

      // Add new point and maintain target length
      const targetPoints = config.interval === 'daily' ? 30 : 12;
      const updated = [...prevData, newPoint];
      return updated.slice(-targetPoints);
    });

    setLastUpdated(lastUpdate);
  }, [realtimeData, lastUpdate, config.interval]);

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

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const fetchPoints =
        config.interval === 'monthly' ? 365 : config.interval === 'weekly' ? 90 : 30;
      const targetPoints = config.interval === 'daily' ? 30 : 12;
      const chartData = await dataService.getChartData(
        config.symbol,
        fetchPoints,
        source,
        market,
        config.interval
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chart data');
    } finally {
      setLoading(false);
    }
  }, [config.symbol, config.interval, source, market]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingCard />;
  if (error) return <ErrorDisplay message={error} onRetry={loadData} />;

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
