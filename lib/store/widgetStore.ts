import { create } from 'zustand';
import type { WidgetConfig, WidgetType, Market } from '@/types/widget';
import { storage } from '@/lib/utils/storage';
import { generateId } from '@/lib/utils/helpers';

interface WidgetStore {
  widgets: WidgetConfig[];
  selectedWidget: string | null;

  addWidget: (widget: Omit<WidgetConfig, 'id' | 'position'>) => void;
  applyTemplate: (widgets: Omit<WidgetConfig, 'id' | 'position'>[]) => void;
  removeWidget: (id: string) => void;
  updateWidget: (id: string, updates: Partial<WidgetConfig>) => void;
  reorderWidgets: (widgets: WidgetConfig[]) => void;
  selectWidget: (id: string | null) => void;
  loadWidgets: () => void;
  saveWidgets: () => void;
  clearWidgets: () => void;
  exportConfig: () => string;
  importConfig: (config: string) => void;
}

export const useWidgetStore = create<WidgetStore>((set, get) => ({
  widgets: [],
  selectedWidget: null,

  addWidget: (widget) => {
    const widgets = get().widgets;
    const newWidget: WidgetConfig = {
      ...widget,
      id: generateId(),
      position: widgets.length,
    };

    set({ widgets: [...widgets, newWidget] });
    get().saveWidgets();
  },

  applyTemplate: (widgets) => {
    const newWidgets = widgets.map((widget, index) => ({
      ...widget,
      id: generateId(),
      position: index,
    }));

    set({ widgets: newWidgets, selectedWidget: null });
    get().saveWidgets();
  },

  removeWidget: (id) => {
    const widgets = get().widgets.filter((w) => w.id !== id);
    const reorderedWidgets = widgets.map((w, index) => ({
      ...w,
      position: index,
    }));

    set({
      widgets: reorderedWidgets,
      selectedWidget: get().selectedWidget === id ? null : get().selectedWidget,
    });
    get().saveWidgets();
  },

  updateWidget: (id, updates) => {
    const widgets = get().widgets.map((w) => (w.id === id ? { ...w, ...updates } : w));

    set({ widgets });
    get().saveWidgets();
  },

  reorderWidgets: (widgets) => {
    const reorderedWidgets = widgets.map((w, index) => ({
      ...w,
      position: index,
    }));

    set({ widgets: reorderedWidgets });
    get().saveWidgets();
  },

  selectWidget: (id) => {
    set({ selectedWidget: id });
  },

  loadWidgets: () => {
    const widgets = storage.get<WidgetConfig[]>('widgets');
    if (Array.isArray(widgets)) {
      set({ widgets });
      return;
    }
    if (widgets) {
      storage.remove('widgets');
    }
    set({ widgets: [] });
  },

  saveWidgets: () => {
    storage.set('widgets', get().widgets);
  },

  clearWidgets: () => {
    set({ widgets: [], selectedWidget: null });
    storage.remove('widgets');
  },

  exportConfig: () => {
    return JSON.stringify(get().widgets, null, 2);
  },

  importConfig: (config) => {
    try {
      const parsed = JSON.parse(config);
      if (!Array.isArray(parsed)) {
        throw new Error('Configuration must be an array of widgets.');
      }

      const validWidgetTypes = new Set(['table', 'finance-card', 'chart']);
      const usedIds = new Set<string>();
      const validatedWidgets: WidgetConfig[] = [];
      const errors: string[] = [];

      parsed.forEach((item, index) => {
        // Basic structure validation
        if (!item || typeof item !== 'object') {
          errors.push(`Widget at index ${index}: Not a valid object`);
          return;
        }

        // Validate required fields
        if (!item.type || typeof item.type !== 'string' || !validWidgetTypes.has(item.type)) {
          errors.push(
            `Widget at index ${index}: Invalid or missing type (must be 'table', 'finance-card', or 'chart')`
          );
          return;
        }

        if (!item.title || typeof item.title !== 'string' || item.title.trim() === '') {
          errors.push(`Widget at index ${index}: Invalid or missing title`);
          return;
        }

        // Validate optional fields
        if (item.description !== undefined && typeof item.description !== 'string') {
          errors.push(`Widget at index ${index}: Description must be a string`);
          return;
        }

        if (item.market !== undefined && item.market !== 'in' && item.market !== 'us') {
          errors.push(`Widget at index ${index}: Market must be 'in' or 'us'`);
          return;
        }

        if (item.refreshInterval !== undefined && typeof item.refreshInterval !== 'number') {
          errors.push(`Widget at index ${index}: refreshInterval must be a number`);
          return;
        }

        if (
          item.config !== undefined &&
          (typeof item.config !== 'object' || item.config === null)
        ) {
          errors.push(`Widget at index ${index}: config must be an object`);
          return;
        }

        if (item.visibleFields !== undefined && !Array.isArray(item.visibleFields)) {
          errors.push(`Widget at index ${index}: visibleFields must be an array`);
          return;
        }

        // Generate unique ID or validate existing one
        let widgetId = item.id;
        if (
          !widgetId ||
          typeof widgetId !== 'string' ||
          widgetId.trim() === '' ||
          usedIds.has(widgetId)
        ) {
          widgetId = generateId();
          if (item.id) {
            console.warn(
              `Widget at index ${index}: Duplicate or invalid id "${item.id}", generated new id "${widgetId}"`
            );
          }
        }
        usedIds.add(widgetId);

        // Normalize position
        const position = typeof item.position === 'number' ? item.position : index;

        // Build validated widget
        const validatedWidget: WidgetConfig = {
          id: widgetId,
          type: item.type as WidgetType,
          title: item.title.trim(),
          position,
        };

        // Add optional fields if present
        if (item.description) validatedWidget.description = item.description;
        if (item.market) validatedWidget.market = item.market as Market;
        if (item.apiEndpoint) validatedWidget.apiEndpoint = item.apiEndpoint;
        if (item.refreshInterval !== undefined)
          validatedWidget.refreshInterval = item.refreshInterval;
        if (item.config) validatedWidget.config = item.config;
        if (item.visibleFields) validatedWidget.visibleFields = item.visibleFields;
        if (item.sortable !== undefined) validatedWidget.sortable = item.sortable;
        if (item.searchEnabled !== undefined) validatedWidget.searchEnabled = item.searchEnabled;
        if (item.pagination !== undefined) validatedWidget.pagination = item.pagination;
        if (item.layout) validatedWidget.layout = item.layout;

        validatedWidgets.push(validatedWidget);
      });

      if (errors.length > 0) {
        throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
      }

      if (validatedWidgets.length === 0) {
        throw new Error('No valid widgets found in configuration.');
      }

      // Normalize positions to avoid collisions
      const normalizedWidgets = validatedWidgets
        .sort((a, b) => a.position - b.position)
        .map((widget, index) => ({
          ...widget,
          position: index,
        }));

      set({ widgets: normalizedWidgets });
      get().saveWidgets();
    } catch (error) {
      console.error('Failed to import configuration:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Invalid configuration format');
    }
  },
}));
