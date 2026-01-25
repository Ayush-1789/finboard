'use client';

import { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { dataService } from '@/lib/api/dataService';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import type {
  FinanceCardConfig,
  TableConfig,
  WidgetConfig,
  ChartConfig,
  ChartInterval,
} from '@/types/widget';
import { toast } from '@/lib/utils/toast';

interface Field {
  key: string;
  label: string;
  type: 'string' | 'number' | 'currency' | 'percent';
}

interface ConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  widgetType: string;
  config: WidgetConfig;
  onSave: (config: WidgetConfig) => void;
}

// Define available fields for each widget type
const WIDGET_FIELDS: Record<string, Field[]> = {
  table: [
    { key: 'symbol', label: 'Symbol', type: 'string' },
    { key: 'name', label: 'Company Name', type: 'string' },
    { key: 'price', label: 'Price', type: 'currency' },
    { key: 'change', label: 'Change', type: 'currency' },
    { key: 'changePercent', label: 'Change (%)', type: 'percent' },
    { key: 'volume', label: 'Volume', type: 'number' },
    { key: 'high', label: 'High', type: 'currency' },
    { key: 'low', label: 'Low', type: 'currency' },
    { key: 'open', label: 'Open', type: 'currency' },
    { key: 'close', label: 'Close', type: 'currency' },
  ],
  'finance-card': [
    { key: 'symbol', label: 'Symbol', type: 'string' },
    { key: 'name', label: 'Company Name', type: 'string' },
    { key: 'price', label: 'Price', type: 'currency' },
    { key: 'change', label: 'Change', type: 'currency' },
    { key: 'changePercent', label: 'Change (%)', type: 'percent' },
    { key: 'volume', label: 'Volume', type: 'number' },
    { key: 'high', label: 'High', type: 'currency' },
    { key: 'low', label: 'Low', type: 'currency' },
  ],
  chart: [
    { key: 'open', label: 'Open Price', type: 'currency' },
    { key: 'high', label: 'High Price', type: 'currency' },
    { key: 'low', label: 'Low Price', type: 'currency' },
    { key: 'close', label: 'Close Price', type: 'currency' },
    { key: 'volume', label: 'Volume', type: 'number' },
  ],
};

export function ConfigModal({ isOpen, onClose, widgetType, config, onSave }: ConfigModalProps) {
  const [localConfig, setLocalConfig] = useState<WidgetConfig>(config);
  const [viewMode, setViewMode] = useState<'grid' | 'json'>('grid');
  const [sampleData, setSampleData] = useState<Record<string, unknown> | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set(['root']));
  const source = useDataSourceStore((state) => state.source);
  const availableFields = WIDGET_FIELDS[widgetType] || [];

  // Reset local config when modal opens
  useEffect(() => {
    if (isOpen) {
      setLocalConfig(config);
      setViewMode('grid');
      if (!sampleData) {
        loadSampleData();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]); // Intentionally only depend on isOpen

  const loadSampleData = async () => {
    setLoadingData(true);
    try {
      let data: unknown;
      const market = localConfig.market || 'us';

      if (widgetType === 'table' || widgetType === 'finance-card') {
        const stocks = await dataService.getStockList(1, source, market);
        data = stocks[0] || {};
      } else if (widgetType === 'chart') {
        const chartData = await dataService.getChartData('AAPL', 1, source, market);
        data = chartData[0] || {};
      }

      setSampleData(data as Record<string, unknown>);
    } catch (error) {
      console.error('Failed to load sample data:', error);
      // Silently fail - user can still use grid view
    } finally {
      setLoadingData(false);
    }
  };

  const toggleNode = (path: string) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(path)) {
      newExpanded.delete(path);
    } else {
      newExpanded.add(path);
    }
    setExpandedNodes(newExpanded);
  };

  const renderValue = (value: unknown): string => {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (typeof value === 'string') return `"${value}"`;
    if (typeof value === 'number') return value.toString();
    if (typeof value === 'boolean') return value.toString();
    if (Array.isArray(value)) return `Array(${value.length})`;
    if (typeof value === 'object') return 'Object';
    return String(value);
  };

  const renderJsonTree = (
    obj: Record<string, unknown>,
    path: string = 'root',
    level: number = 0
  ) => {
    return Object.entries(obj).map(([key, value]) => {
      const currentPath = `${path}.${key}`;
      const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
      const isExpanded = expandedNodes.has(currentPath);
      const isPrimitive = !isObject && !Array.isArray(value);
      const isSelected = getActiveFields().includes(key);
      const isAvailable = availableFields.some((f) => f.key === key);

      return (
        <div key={currentPath} style={{ marginLeft: `${level * 16}px` }}>
          <div className="flex items-center py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded px-2 group">
            {isObject && (
              <button
                onClick={() => toggleNode(currentPath)}
                className="mr-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 w-4 h-4 flex items-center justify-center"
              >
                {isExpanded ? '▼' : '▶'}
              </button>
            )}

            {!isObject && !Array.isArray(value) && (
              <div className="mr-2 w-4 h-4 flex items-center justify-center">
                {isAvailable && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleToggleField(key)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                )}
              </div>
            )}

            <span className="font-mono text-sm flex-1 min-w-0">
              <span className="text-blue-600 dark:text-blue-400 font-semibold">{key}</span>
              <span className="text-slate-500 mx-1.5">:</span>
              <span className="text-slate-700 dark:text-slate-300">{renderValue(value)}</span>
            </span>

            {isPrimitive && (
              <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                {typeof value}
              </span>
            )}
          </div>

          {isObject && isExpanded && (
            <div>{renderJsonTree(value as Record<string, unknown>, currentPath, level + 1)}</div>
          )}
        </div>
      );
    });
  };

  const getActiveFields = () => {
    if (widgetType === 'table' || widgetType === 'finance-card') {
      const fields = (localConfig.config as TableConfig | FinanceCardConfig | undefined)?.fields as
        | string[]
        | undefined;
      return fields && Array.isArray(fields) ? fields : availableFields.map((f) => f.key);
    }
    return (localConfig.visibleFields as string[]) || availableFields.map((f) => f.key);
  };

  const setActiveFields = (fields: string[]) => {
    if (widgetType === 'table' || widgetType === 'finance-card') {
      setLocalConfig({
        ...localConfig,
        config: { ...(localConfig.config as TableConfig | FinanceCardConfig), fields } as
          | TableConfig
          | FinanceCardConfig,
      });
      return;
    }
    setLocalConfig({ ...localConfig, visibleFields: fields });
  };

  const handleToggleField = (fieldKey: string) => {
    const currentFields = getActiveFields();
    const newFields = currentFields.includes(fieldKey)
      ? currentFields.filter((f) => f !== fieldKey)
      : [...currentFields, fieldKey];
    setActiveFields(newFields);
  };

  const handleSelectAll = () => {
    setActiveFields(availableFields.map((f) => f.key));
  };

  const handleDeselectAll = () => {
    setActiveFields([]);
  };

  const handleSave = () => {
    // Prevent saving with no fields selected
    const currentFields = getActiveFields();
    if (currentFields.length === 0) {
      toast.warning('No fields selected', 'Please select at least one field to display');
      return;
    }
    onSave(localConfig);
    onClose();
    toast.success('Widget updated', 'Your changes have been saved successfully');
  };

  const visibleFields = getActiveFields();
  const canSave = visibleFields.length > 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Configure Widget" size="lg">
      <div className="space-y-6">
        {/* Chart Interval - Show at top for chart widgets */}
        {widgetType === 'chart' && (
          <div className="-mt-2 mb-4 p-4 bg-gradient-to-r from-blue-500/10 to-purple-500/10 dark:from-blue-500/20 dark:to-purple-500/20 rounded-xl border border-blue-300 dark:border-blue-700">
            <h3 className="font-semibold text-lg text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <span>📊</span> Chart Interval
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
              Choose the time interval for data aggregation on the chart.
            </p>
            <Select
              value={(localConfig.config as ChartConfig)?.interval ?? 'daily'}
              onChange={(e) =>
                setLocalConfig({
                  ...localConfig,
                  config: {
                    ...(localConfig.config as ChartConfig),
                    interval: e.target.value as ChartInterval,
                  } as ChartConfig,
                })
              }
              options={[
                { value: 'daily', label: 'Daily (last 30 days)' },
                { value: 'weekly', label: 'Weekly (last 12 weeks)' },
                { value: 'monthly', label: 'Monthly (last 12 months)' },
              ]}
            />
          </div>
        )}

        {/* Description */}
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
          <p className="text-sm text-blue-800 dark:text-blue-200">
            <strong>Field Selection:</strong> Choose which data fields to display in your widget.
            Switch between Grid View and JSON View to see the data structure.
          </p>
        </div>

        {/* View Mode Toggle and Quick Actions */}
        <div className="flex gap-2 flex-wrap items-center">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'grid' ? 'json' : 'grid')}
            disabled={!sampleData && !loadingData}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {viewMode === 'grid' ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                />
              )}
            </svg>
            {viewMode === 'grid' ? 'JSON View' : 'Grid View'}
          </button>
          <Button variant="secondary" size="sm" onClick={handleSelectAll}>
            Select All
          </Button>
          <Button variant="secondary" size="sm" onClick={handleDeselectAll}>
            Deselect All
          </Button>
          <div className="ml-auto text-sm text-slate-600 dark:text-slate-400">
            {visibleFields.length} of {availableFields.length} selected
          </div>
        </div>

        {/* Field List or JSON Explorer */}
        {viewMode === 'json' && sampleData ? (
          <div className="space-y-3">
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 max-h-[400px] overflow-y-auto bg-slate-50 dark:bg-slate-900/50 font-mono text-sm">
              {renderJsonTree(sampleData)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tip: Check the boxes next to field names to include them in your widget. Expandable
              objects show nested data.
            </p>
          </div>
        ) : viewMode === 'json' && loadingData ? (
          <div className="flex items-center justify-center py-12 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-sm text-slate-600 dark:text-slate-400">Loading sample data...</p>
            </div>
          </div>
        ) : viewMode === 'json' && !sampleData ? (
          <div className="flex items-center justify-center py-12 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                Failed to load sample data
              </p>
              <Button variant="secondary" size="sm" onClick={loadSampleData}>
                Retry
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[400px] overflow-y-auto p-1">
            {availableFields.map((field) => {
              const isChecked = visibleFields.includes(field.key);
              return (
                <label
                  key={field.key}
                  className={`flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                    isChecked
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleField(field.key)}
                    className="mt-0.5 h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white">{field.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Type: {field.type}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        )}

        {/* Widget-specific options */}
        {widgetType === 'table' && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
            <h3 className="font-medium text-slate-900 dark:text-white mb-3">Table Options</h3>
            <div className="space-y-3">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={localConfig.sortable !== false}
                  onChange={(e) => setLocalConfig({ ...localConfig, sortable: e.target.checked })}
                  className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Enable column sorting
                </span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={
                    ((localConfig.config as TableConfig | undefined)?.searchEnabled ?? true) !==
                    false
                  }
                  onChange={(e) =>
                    setLocalConfig({
                      ...localConfig,
                      config: {
                        ...(localConfig.config as TableConfig),
                        searchEnabled: e.target.checked,
                      },
                    })
                  }
                  className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">Enable search</span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={localConfig.pagination !== false}
                  onChange={(e) => setLocalConfig({ ...localConfig, pagination: e.target.checked })}
                  className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Enable pagination
                </span>
              </label>
            </div>
          </div>
        )}

        {widgetType === 'chart' && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
            <div>
              <h3 className="font-medium text-slate-900 dark:text-white mb-3">Change % Basis</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
                Choose how the change and change % displayed above the chart is calculated.
              </p>
              <div className="space-y-2">
                <label className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="chart-change-basis"
                    checked={
                      ((localConfig.config as ChartConfig)?.changeBasis ?? 'previous') ===
                      'previous'
                    }
                    onChange={() =>
                      setLocalConfig({
                        ...localConfig,
                        config: {
                          ...(localConfig.config as ChartConfig),
                          changeBasis: 'previous',
                        } as ChartConfig,
                      })
                    }
                    className="h-4 w-4 border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    Previous period (1D/1W/1M)
                  </span>
                </label>
                <label className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="chart-change-basis"
                    checked={
                      ((localConfig.config as ChartConfig)?.changeBasis ?? 'previous') === 'range'
                    }
                    onChange={() =>
                      setLocalConfig({
                        ...localConfig,
                        config: {
                          ...(localConfig.config as ChartConfig),
                          changeBasis: 'range',
                        } as ChartConfig,
                      })
                    }
                    className="h-4 w-4 border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    Range change (first → last)
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {widgetType === 'finance-card' && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
            <h3 className="font-medium text-slate-900 dark:text-white mb-3">Card Layout</h3>
            <Select
              value={(localConfig.config as FinanceCardConfig | undefined)?.layout ?? 'grid'}
              onChange={(e) =>
                setLocalConfig({
                  ...localConfig,
                  config: {
                    ...(localConfig.config as FinanceCardConfig),
                    layout: e.target.value as 'list' | 'single' | 'grid',
                  },
                })
              }
              options={[
                { value: 'grid', label: 'Grid Layout' },
                { value: 'list', label: 'List Layout' },
                { value: 'single', label: 'Single Card' },
              ]}
            />
          </div>
        )}

        {/* Market Selection */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
          <h3 className="font-medium text-slate-900 dark:text-white mb-2">Market / Data Source</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
            Choose which market this widget should fetch data from.
          </p>
          <div className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 ring-1 ring-black/5 dark:ring-white/10 p-1">
            <button
              type="button"
              onClick={() => setLocalConfig({ ...localConfig, market: 'in' })}
              className={`px-4 py-1.5 text-sm font-semibold rounded-full transition-colors ${
                (localConfig.market ?? 'in') === 'in'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              India (INR)
            </button>
            <button
              type="button"
              onClick={() => setLocalConfig({ ...localConfig, market: 'us' })}
              className={`px-4 py-1.5 text-sm font-semibold rounded-full transition-colors ${
                localConfig.market === 'us'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              US (USD)
            </button>
          </div>
        </div>

        {/* Common widget options */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
          <h3 className="font-medium text-slate-900 dark:text-white mb-2">Refresh Interval</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
            Set how often this widget refreshes its data. Minimum 10 seconds, or use 0 to turn off
            auto-refresh.
          </p>
          <div className="relative">
            <Input
              type="number"
              min={0}
              max={86400}
              value={Math.round(((localConfig.refreshInterval ?? 60000) / 1000) * 1000) / 1000}
              onChange={(e) => {
                const raw = Number(e.target.value);
                let seconds = Number.isFinite(raw) ? Math.max(0, Math.min(86400, raw)) : 0;
                // Enforce minimum of 10 seconds unless it's 0 (disabled)
                if (seconds > 0 && seconds < 10) {
                  seconds = 10;
                }
                setLocalConfig({ ...localConfig, refreshInterval: Math.round(seconds * 1000) });
              }}
              className="pr-8"
              style={
                {
                  MozAppearance: 'textfield',
                  WebkitAppearance: 'none',
                  appearance: 'textfield',
                } as React.CSSProperties
              }
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => {
                  const current =
                    Math.round(((localConfig.refreshInterval ?? 60000) / 1000) * 1000) / 1000;
                  let newValue = current + 1;
                  // Jump from 0 to 10 when incrementing
                  if (current === 0) {
                    newValue = 10;
                  }
                  newValue = Math.min(86400, newValue);
                  setLocalConfig({ ...localConfig, refreshInterval: Math.round(newValue * 1000) });
                }}
                className="w-5 h-4 flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <svg
                  className="w-3 h-3 text-slate-600 dark:text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 15l7-7 7 7"
                  />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => {
                  const current =
                    Math.round(((localConfig.refreshInterval ?? 60000) / 1000) * 1000) / 1000;
                  let newValue = current - 1;
                  // Jump from 10 to 0 when decrementing below minimum
                  if (newValue > 0 && newValue < 10) {
                    newValue = 0;
                  }
                  newValue = Math.max(0, newValue);
                  setLocalConfig({ ...localConfig, refreshInterval: Math.round(newValue * 1000) });
                }}
                className="w-5 h-4 flex items-center justify-center rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <svg
                  className="w-3 h-3 text-slate-600 dark:text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Seconds (0 or 10..86400). Example: 60 = 1 minute.
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button onClick={handleSave} className="flex-1" disabled={!canSave}>
            Save Changes
          </Button>
        </div>
      </div>
    </Modal>
  );
}
