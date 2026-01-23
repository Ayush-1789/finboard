'use client';

import React, { useEffect, useState } from 'react';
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
import type { WidgetConfig } from '@/types/widget';
import { TableWidget } from '../widgets/TableWidget';
import { FinanceCardWidget } from '../widgets/FinanceCardWidget';
import { ChartWidget } from '../widgets/ChartWidget';
import { Button } from '../ui/Button';
import { AddWidgetModal } from './AddWidgetModal';
import { ConfigModal } from '../widgets/ConfigModal';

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
        className="cursor-move bg-white dark:bg-gray-800 rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 opacity-80 hover:opacity-100"
        title="Drag to reorder"
        tabIndex={-1}
        style={{ marginRight: 4 }}
      >
        <svg className="w-5 h-5 text-gray-600 dark:text-gray-400" fill="currentColor" viewBox="0 0 20 20">
          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
        </svg>
      </button>
    );
    switch (widget.type) {
      case 'table':
        return (
          <TableWidget
            title={widget.title}
            config={widget.config as any}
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
            config={widget.config as any}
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
            config={widget.config as any}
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
  const { widgets, reorderWidgets, loadWidgets, exportConfig, importConfig, clearWidgets, updateWidget } = useWidgetStore();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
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
      const oldIndex = widgets.findIndex((w) => w.id === active.id);
      const newIndex = widgets.findIndex((w) => w.id === over.id);
      const newWidgets = arrayMove(widgets, oldIndex, newIndex);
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
  };

  const handleImport = () => {
    try {
      importConfig(importText);
      setShowImportModal(false);
      setImportText('');
    } catch (error) {
      alert('Invalid configuration file. Please check the format.');
    }
  };

  return (
    <div className="min-h-screen bg-transparent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="rounded-2xl bg-white/70 dark:bg-slate-900/60 backdrop-blur-xl ring-1 ring-black/5 dark:ring-white/10 p-6 md:p-8 mb-8 shadow-xl shadow-black/5">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">My Dashboard</h2>
              <p className="text-slate-600 dark:text-slate-300 mt-2">
                Build a live finance workspace with tailored widgets.
              </p>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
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

        {widgets.length === 0 ? (
          <div className="bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl shadow-xl ring-1 ring-black/5 dark:ring-white/10 p-12">
            <div className="text-center">
              <svg
                className="mx-auto h-12 w-12 text-slate-400 dark:text-slate-500"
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
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                No widgets yet
              </h3>
              <p className="mt-2 text-slate-600 dark:text-slate-300">
                Get started by adding your first widget to the dashboard
              </p>
              <Button variant="primary" onClick={() => setIsAddModalOpen(true)} className="mt-6">
                Add Your First Widget
              </Button>
            </div>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={widgets.map((w) => w.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-6">
                {widgets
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

      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black bg-opacity-50 backdrop-blur-sm"
            onClick={() => setShowImportModal(false)}
          />
          <div className="relative bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full mx-4 p-6">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">
              Import Configuration
            </h2>
            <textarea
              className="w-full h-64 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white font-mono text-sm"
              placeholder="Paste your configuration JSON here..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="flex justify-end space-x-3 mt-4">
              <Button variant="secondary" onClick={() => setShowImportModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleImport}>
                Import
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
