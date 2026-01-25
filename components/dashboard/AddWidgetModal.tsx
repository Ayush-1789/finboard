'use client';

import { useState } from 'react';
import { useWidgetStore } from '@/lib/store/widgetStore';
import type {
  WidgetType,
  ChartInterval,
  ChartType,
  FinanceCardType,
  Market,
  TableConfig,
  FinanceCardConfig,
  ChartConfig,
} from '@/types/widget';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';

interface AddWidgetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddWidgetModal = ({ isOpen, onClose }: AddWidgetModalProps) => {
  const addWidget = useWidgetStore((state) => state.addWidget);

  const [widgetType, setWidgetType] = useState<WidgetType>('table');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [refreshInterval, setRefreshInterval] = useState(60000);

  const [market, setMarket] = useState<Market>('in');

  const [chartInterval, setChartInterval] = useState<ChartInterval>('daily');
  const [chartType, setChartType] = useState<ChartType>('line');
  const [symbol, setSymbol] = useState('RELIANCE');

  const [cardType, setCardType] = useState<FinanceCardType>('watchlist');
  const [layout, setLayout] = useState<'list' | 'single' | 'grid'>('list');

  const handleMarketChange = (next: Market) => {
    setMarket(next);
    // Keep the chart symbol sensible when switching markets (only if the user hasn't customized it)
    if (next === 'in' && symbol.trim().toUpperCase() === 'AAPL') {
      setSymbol('RELIANCE');
    }
    if (next === 'us' && symbol.trim().toUpperCase() === 'RELIANCE') {
      setSymbol('AAPL');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) return;

    let config: TableConfig | FinanceCardConfig | ChartConfig | undefined;

    if (widgetType === 'table') {
      config = {
        fields: ['symbol', 'name', 'price', 'change', 'changePercent', 'volume'],
        searchEnabled: true,
        filterEnabled: true,
        itemsPerPage: 10,
      };
    } else if (widgetType === 'finance-card') {
      config = {
        cardType,
        fields: ['symbol', 'price', 'change', 'changePercent'],
        layout,
      };
    } else if (widgetType === 'chart') {
      config = {
        chartType,
        interval: chartInterval,
        symbol,
        period: 30,
        changeBasis: 'previous',
      };
    }

    addWidget({
      type: widgetType,
      title,
      description: description.trim() || undefined,
      refreshInterval,
      config,
      market,
    });

    setTitle('');
    setDescription('');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add New Widget" size="lg">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Market
          </label>
          <div className="inline-flex items-center rounded-full bg-white/70 dark:bg-slate-900/70 ring-1 ring-black/5 dark:ring-white/10 p-1">
            <button
              type="button"
              onClick={() => handleMarketChange('in')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                market === 'in'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              India (INR)
            </button>
            <button
              type="button"
              onClick={() => handleMarketChange('us')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                market === 'us'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              US (USD)
            </button>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Widget Type
          </label>
          <Select
            value={widgetType}
            onChange={(e) => setWidgetType(e.target.value as WidgetType)}
            options={[
              { value: 'table', label: 'Table - Trending Gainers & Losers' },
              { value: 'finance-card', label: 'Finance Card - Watchlist/Gainers' },
              { value: 'chart', label: 'Chart - Price Visualization' },
            ]}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Widget Title
          </label>
          <Input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter widget title"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Description <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <Input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of this widget"
          />
        </div>

        {widgetType === 'chart' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Symbol
              </label>
              <Input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder={
                  market === 'in'
                    ? 'Enter stock name/ticker (e.g., RELIANCE, TATA STEEL)'
                    : 'Enter stock symbol (e.g., AAPL)'
                }
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Chart Type
                </label>
                <Select
                  value={chartType}
                  onChange={(e) => setChartType(e.target.value as ChartType)}
                  options={[
                    { value: 'line', label: 'Line Chart' },
                    { value: 'candlestick', label: 'Candlestick Chart' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Interval
                </label>
                <Select
                  value={chartInterval}
                  onChange={(e) => setChartInterval(e.target.value as ChartInterval)}
                  options={[
                    { value: 'daily', label: 'Daily' },
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'monthly', label: 'Monthly' },
                  ]}
                />
              </div>
            </div>
          </>
        )}

        {widgetType === 'finance-card' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Card Type
              </label>
              <Select
                value={cardType}
                onChange={(e) => setCardType(e.target.value as FinanceCardType)}
                options={[
                  { value: 'watchlist', label: 'Watchlist' },
                  { value: 'gainers', label: 'Market Gainers' },
                  { value: 'performance', label: 'Performance' },
                  { value: 'financial', label: 'Financial Data' },
                ]}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Layout
              </label>
              <Select
                value={layout}
                onChange={(e) => setLayout(e.target.value as 'list' | 'single' | 'grid')}
                options={[
                  { value: 'list', label: 'List View' },
                  { value: 'grid', label: 'Grid View' },
                  { value: 'single', label: 'Single Card' },
                ]}
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Refresh Interval (seconds)
          </label>
          <Input
            type="number"
            value={refreshInterval / 1000}
            onChange={(e) => setRefreshInterval(Number(e.target.value) * 1000)}
            min={0}
            max={86400}
          />
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Set to 0 to turn off auto-refresh. Max 86400 seconds (1 day).
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button type="submit" variant="primary" className="w-full sm:w-auto">
            Add Widget
          </Button>
        </div>
      </form>
    </Modal>
  );
};
