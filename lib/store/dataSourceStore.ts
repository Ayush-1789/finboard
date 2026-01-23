import { create } from 'zustand';
import { storage } from '@/lib/utils/storage';

export type DataSource = 'mock' | 'alpha';

interface DataSourceStore {
  source: DataSource;
  setSource: (source: DataSource) => void;
  loadSource: () => void;
}

export const useDataSourceStore = create<DataSourceStore>((set) => ({
  source: 'mock',

  setSource: (source) => {
    set({ source });
    storage.set('data_source', source);
  },

  loadSource: () => {
    const saved = storage.get<DataSource>('data_source');
    if (saved) {
      set({ source: saved });
    }
  },
}));
