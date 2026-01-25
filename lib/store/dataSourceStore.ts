import { create } from 'zustand';
import { storage } from '@/lib/utils/storage';
import { getWebSocketManager } from '@/lib/websocket/WebSocketManager';

export type DataSource = 'mock' | 'alpha' | 'websocket';

interface DataSourceStore {
  source: DataSource;
  websocketEnabled: boolean;
  websocketConnected: boolean;
  setSource: (source: DataSource) => void;
  loadSource: () => void;
  connectWebSocket: () => Promise<void>;
  disconnectWebSocket: () => void;
  setWebSocketConnected: (connected: boolean) => void;
}

export const useDataSourceStore = create<DataSourceStore>((set, get) => ({
  source: 'mock',
  websocketEnabled: false,
  websocketConnected: false,

  setSource: (source) => {
    set({ source });
    storage.set('data_source', source);

    // Enable WebSocket when source is 'websocket'
    if (source === 'websocket') {
      set({ websocketEnabled: true });
      // Auto-connect when switching to WebSocket source
      get().connectWebSocket();
    } else {
      // Disconnect WebSocket when switching to other sources
      set({ websocketEnabled: false });
      get().disconnectWebSocket();
    }
  },

  loadSource: () => {
    const saved = storage.get<DataSource>('data_source');
    if (saved) {
      set({ source: saved });
      if (saved === 'websocket') {
        set({ websocketEnabled: true });
      }
    }
  },

  connectWebSocket: async () => {
    try {
      const manager = getWebSocketManager();
      await manager.connect();
      set({ websocketConnected: true, websocketEnabled: true });
      console.log('[DataSourceStore] WebSocket connected');
    } catch (error) {
      console.error('[DataSourceStore] Failed to connect WebSocket:', error);
      set({ websocketConnected: false });
      throw error;
    }
  },

  disconnectWebSocket: () => {
    try {
      const manager = getWebSocketManager();
      manager.disconnect();
      set({ websocketConnected: false, websocketEnabled: false });
      console.log('[DataSourceStore] WebSocket disconnected');
    } catch (error) {
      console.error('[DataSourceStore] Failed to disconnect WebSocket:', error);
    }
  },

  setWebSocketConnected: (connected: boolean) => {
    set({ websocketConnected: connected });
  },
}));
