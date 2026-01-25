'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useWidgetStore } from '@/lib/store/widgetStore';
import type { WidgetConfig, TableConfig, FinanceCardConfig, ChartConfig } from '@/types/widget';
import { Button } from '../ui/Button';
import { AddWidgetModal } from './AddWidgetModal';
import { ConfigModal } from '../widgets/ConfigModal';
import { WidgetSkeleton } from '../ui/Loading';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { toast } from '@/lib/utils/toast';

const TableWidget = dynamic(
  () => import('../widgets/TableWidget').then((mod) => ({ default: mod.TableWidget })),
  {
    loading: () => <WidgetSkeleton />,
    ssr: false,
  }
);

const FinanceCardWidget = dynamic(
  () => import('../widgets/FinanceCardWidget').then((mod) => ({ default: mod.FinanceCardWidget })),
  {
    loading: () => <WidgetSkeleton />,
    ssr: false,
  }
);

const ChartWidget = dynamic(
  () => import('../widgets/ChartWidget').then((mod) => ({ default: mod.ChartWidget })),
  {
    loading: () => <WidgetSkeleton />,
    ssr: false,
  }
);

interface SortableWidgetProps {
  widget: WidgetConfig;
  onEdit: () => void;
}

const SortableWidget = ({ widget, onEdit }: SortableWidgetProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
  });

  const removeWidget = useWidgetStore((state) => state.removeWidget);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const renderWidget = () => {
    const dragHandle = (
      <button
        {...listeners}
        className="cursor-move rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-700 hover:border hover:border-gray-200 dark:hover:border-gray-700"
        title="Drag to reorder"
        tabIndex={-1}
        style={{ marginRight: 4 }}
      >
        <svg
          className="w-5 h-5 text-gray-600 dark:text-gray-400"
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M7 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 2zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 7 14zm6-8a2 2 0 1 0-.001-4.001A2 2 0 0 0 13 6zm0 2a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 8zm0 6a2 2 0 1 0 .001 4.001A2 2 0 0 0 13 14z" />
        </svg>
      </button>
    );
    switch (widget.type) {
      case 'table':
        return (
          <TableWidget
            title={widget.title}
            config={widget.config as TableConfig}
            onRemove={() => removeWidget(widget.id)}
            onEdit={onEdit}
            widgetConfig={widget}
            dragHandle={dragHandle}
            refreshInterval={widget.refreshInterval}
          />
        );
      case 'finance-card':
        return (
          <FinanceCardWidget
            title={widget.title}
            config={widget.config as FinanceCardConfig}
            onRemove={() => removeWidget(widget.id)}
            onEdit={onEdit}
            widgetConfig={widget}
            dragHandle={dragHandle}
            refreshInterval={widget.refreshInterval}
          />
        );
      case 'chart':
        return (
          <ChartWidget
            title={widget.title}
            config={widget.config as ChartConfig}
            onRemove={() => removeWidget(widget.id)}
            onEdit={onEdit}
            widgetConfig={widget}
            dragHandle={dragHandle}
            refreshInterval={widget.refreshInterval}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} className="relative group">
      {renderWidget()}
    </div>
  );
};

export const Dashboard = () => {
  const {
    widgets,
    reorderWidgets,
    loadWidgets,
    exportConfig,
    importConfig,
    clearWidgets,
    updateWidget,
    applyTemplate,
  } = useWidgetStore();
  const safeWidgets = Array.isArray(widgets) ? widgets : [];
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    templateId: string | null;
  }>({
    isOpen: false,
    templateId: null,
  });
  const [configModalState, setConfigModalState] = useState<{
    isOpen: boolean;
    widgetId: string | null;
    widgetType: string;
    config: WidgetConfig | null;
  }>({
    isOpen: false,
    widgetId: null,
    widgetType: '',
    config: null,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    loadWidgets();
  }, [loadWidgets]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = safeWidgets.findIndex((w) => w.id === active.id);
      const newIndex = safeWidgets.findIndex((w) => w.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return;
      const newWidgets = arrayMove(safeWidgets, oldIndex, newIndex);
      reorderWidgets(newWidgets);
    }
  };

  const handleOpenConfig = (widget: WidgetConfig) => {
    setConfigModalState({
      isOpen: true,
      widgetId: widget.id,
      widgetType: widget.type,
      config: widget,
    });
  };

  const handleCloseConfig = () => {
    setConfigModalState({
      isOpen: false,
      widgetId: null,
      widgetType: '',
      config: null,
    });
  };

  const handleSaveConfig = (newConfig: WidgetConfig) => {
    if (configModalState.widgetId) {
      updateWidget(configModalState.widgetId, newConfig);
    }
  };

  const handleExport = () => {
    const config = exportConfig();
    const blob = new Blob([config], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finboard-config-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Configuration exported', 'Your dashboard configuration has been downloaded');
  };

  const dashboardTemplates = [
    {
      id: 'india-market-pulse',
      name: 'India Market Pulse',
      description: 'Trending movers, gainers, and a price chart for India markets.',
      widgets: [
        {
          type: 'table',
          title: 'India Movers',
          refreshInterval: 60000,
          market: 'in',
          config: {
            fields: ['symbol', 'name', 'price', 'change', 'changePercent', 'volume'],
            searchEnabled: true,
            filterEnabled: true,
            itemsPerPage: 10,
          },
        },
        {
          type: 'finance-card',
          title: 'Top Gainers',
          refreshInterval: 60000,
          market: 'in',
          config: {
            cardType: 'gainers',
            fields: ['symbol', 'price', 'change', 'changePercent'],
            layout: 'grid',
          },
        },
        {
          type: 'chart',
          title: 'RELIANCE Trend',
          refreshInterval: 300000,
          market: 'in',
          config: {
            chartType: 'line',
            interval: 'daily',
            symbol: 'RELIANCE',
            period: 60,
            changeBasis: 'previous',
          },
        },
      ],
    },
    {
      id: 'us-tech-watch',
      name: 'US Tech Watch',
      description: 'US movers with a tech watchlist and spotlight chart.',
      widgets: [
        {
          type: 'table',
          title: 'US Movers',
          refreshInterval: 60000,
          market: 'us',
          config: {
            fields: ['symbol', 'name', 'price', 'change', 'changePercent', 'volume'],
            searchEnabled: true,
            filterEnabled: true,
            itemsPerPage: 10,
          },
        },
        {
          type: 'finance-card',
          title: 'Tech Watchlist',
          refreshInterval: 60000,
          market: 'us',
          config: {
            cardType: 'watchlist',
            fields: ['symbol', 'price', 'change', 'changePercent'],
            layout: 'list',
          },
        },
        {
          type: 'chart',
          title: 'AAPL Price',
          refreshInterval: 300000,
          market: 'us',
          config: {
            chartType: 'line',
            interval: 'daily',
            symbol: 'AAPL',
            period: 90,
            changeBasis: 'previous',
          },
        },
      ],
    },
    {
      id: 'compact-overview',
      name: 'Compact Overview',
      description: 'Balanced layout for quick glance performance.',
      widgets: [
        {
          type: 'finance-card',
          title: 'Performance Snapshot',
          refreshInterval: 60000,
          market: 'in',
          config: {
            cardType: 'performance',
            fields: ['symbol', 'price', 'change', 'changePercent'],
            layout: 'list',
          },
        },
        {
          type: 'chart',
          title: 'Market Trend',
          refreshInterval: 300000,
          market: 'in',
          config: {
            chartType: 'line',
            interval: 'weekly',
            symbol: 'NIFTY',
            period: 52,
            changeBasis: 'previous',
          },
        },
        {
          type: 'table',
          title: 'Active Stocks',
          refreshInterval: 60000,
          market: 'in',
          config: {
            fields: ['symbol', 'name', 'price', 'change', 'changePercent', 'volume'],
            searchEnabled: true,
            filterEnabled: true,
            itemsPerPage: 8,
          },
        },
      ],
    },
  ];

  const handleApplyTemplate = (templateId: string) => {
    if (widgets.length > 0) {
      setConfirmDialog({ isOpen: true, templateId });
    } else {
      applyTemplateById(templateId);
    }
  };

  const applyTemplateById = (templateId: string) => {
    const template = dashboardTemplates.find((item) => item.id === templateId);
    if (!template) return;
    applyTemplate(template.widgets as WidgetConfig[]);
    toast.success('Template applied', `${template.name} has been loaded successfully`);
  };

  const handleConfirmTemplate = () => {
    if (confirmDialog.templateId) {
      applyTemplateById(confirmDialog.templateId);
    }
    setConfirmDialog({ isOpen: false, templateId: null });
  };

  const handleCancelTemplate = () => {
    setConfirmDialog({ isOpen: false, templateId: null });
  };

  const handleImport = () => {
    try {
      importConfig(importText);
      setShowImportModal(false);
      setImportText('');
      toast.success('Configuration imported', 'Your dashboard has been restored successfully');
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Invalid configuration file. Please check the format.';
      toast.error('Import failed', message);
    }
  };

  const handleLoadSample = async () => {
    try {
      const response = await fetch('/sample-config.json');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const sampleConfig = await response.json();
      setImportText(JSON.stringify(sampleConfig, null, 2));
      toast.info('Sample loaded', 'You can now review and import the sample configuration');
    } catch {
      toast.error('Failed to load sample', 'Could not fetch the sample configuration file');
    }
  };

  return (
    <div className="min-h-screen bg-transparent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <div className="rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl ring-1 ring-black/5 dark:ring-white/10 p-4 sm:p-6 md:p-8 mb-6 sm:mb-8 shadow-xl shadow-black/5">
          <div className="flex flex-col gap-4 sm:gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
                My Dashboard
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1 sm:mt-2">
                Build a live finance workspace with tailored widgets.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Button variant="secondary" size="sm" onClick={handleExport}>
                Export
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowImportModal(true)}>
                Import
              </Button>
              {widgets.length > 0 && (
                <Button variant="danger" size="sm" onClick={clearWidgets}>
                  Clear All
                </Button>
              )}
              <Button variant="primary" onClick={() => setIsAddModalOpen(true)}>
                Add Widget
              </Button>
            </div>
          </div>
        </div>

        <div className="mb-6 sm:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              Dashboard Templates
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Apply a prebuilt layout in one click
            </span>
          </div>
          <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
            {dashboardTemplates.map((template) => (
              <div
                key={template.id}
                className="rounded-2xl border border-slate-200/70 dark:border-slate-700/70 bg-white/70 dark:bg-slate-900/60 p-4 sm:p-5 shadow-sm h-full flex flex-col"
              >
                <h4 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  {template.name}
                </h4>
                <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                  {template.description}
                </p>
                <div className="mt-auto pt-3 sm:pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleApplyTemplate(template.id)}
                    className="w-full sm:w-auto"
                  >
                    Use Template
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {safeWidgets.length === 0 ? (
          <div className="bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl shadow-xl ring-1 ring-black/5 dark:ring-white/10 p-8 sm:p-12">
            <div className="text-center">
              <svg
                className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-slate-400 dark:text-slate-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
              <h3 className="mt-4 text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                No widgets yet
              </h3>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Get started by adding your first widget to the dashboard
              </p>
              <Button
                variant="primary"
                onClick={() => setIsAddModalOpen(true)}
                className="mt-4 sm:mt-6 w-full sm:w-auto"
              >
                Add Your First Widget
              </Button>
            </div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={safeWidgets.map((w) => w.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-6">
                {safeWidgets
                  .slice()
                  .sort((a, b) => a.position - b.position)
                  .map((widget) => (
                    <SortableWidget
                      key={widget.id}
                      widget={widget}
                      onEdit={() => handleOpenConfig(widget)}
                    />
                  ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Config Modal */}
      {configModalState.config && (
        <ConfigModal
          isOpen={configModalState.isOpen}
          onClose={handleCloseConfig}
          widgetType={configModalState.widgetType}
          config={configModalState.config}
          onSave={handleSaveConfig}
        />
      )}

      <AddWidgetModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title="Apply Template?"
        message="This will replace all your current widgets with the template. This action cannot be undone."
        confirmText="Apply Template"
        cancelText="Cancel"
        onConfirm={handleConfirmTemplate}
        onCancel={handleCancelTemplate}
        type="warning"
      />

      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-md"
            onClick={() => setShowImportModal(false)}
          />
          <div className="relative bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white mb-3 sm:mb-4">
              Import Configuration
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mb-3">
              Paste your exported configuration JSON or load a sample to get started.
            </p>
            <textarea
              className="w-full h-48 sm:h-64 px-3 sm:px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white font-mono text-xs sm:text-sm"
              placeholder="Paste your configuration JSON here..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 mt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleLoadSample}
                className="w-full sm:w-auto"
              >
                Load Sample
              </Button>
              <div className="flex flex-col-reverse sm:flex-row gap-2 sm:gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setShowImportModal(false)}
                  className="flex-1 sm:flex-initial"
                >
                  Cancel
                </Button>
                <Button variant="primary" onClick={handleImport} className="flex-1 sm:flex-initial">
                  Import
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
