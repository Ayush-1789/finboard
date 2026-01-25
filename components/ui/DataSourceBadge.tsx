'use client';

import { useDataSourceStore } from '@/lib/store/dataSourceStore';

export const DataSourceBadge = () => {
  const source = useDataSourceStore((state) => state.source);
  const websocketConnected = useDataSourceStore((state) => state.websocketConnected);

  if (source === 'mock') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
        Mock
      </span>
    );
  }

  if (source === 'alpha') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">
        <span className="w-1.5 h-1.5 rounded-full bg-green-600 dark:bg-green-400 animate-pulse" />
        Live API
      </span>
    );
  }

  if (source === 'websocket') {
    if (websocketConnected) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 animate-pulse" />
          Live WebSocket
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
          WebSocket (Disconnected)
        </span>
      );
    }
  }

  return null;
};
