import { create } from 'zustand';
import type { WidgetConfig } from '@/types/widget';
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
    const widgets = get().widgets.map((w) =>
      w.id === id ? { ...w, ...updates } : w
    );
    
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
      const widgets = parsed.filter((item) => item && typeof item === 'object') as WidgetConfig[];
      if (widgets.length === 0) {
        throw new Error('No widgets found in configuration.');
      }
      set({ widgets });
      get().saveWidgets();
    } catch (error) {
      console.error('Failed to import configuration:', error);
      throw new Error('Invalid configuration format');
    }
  },
}));
