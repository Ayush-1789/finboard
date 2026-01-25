'use client';

import { useEffect, useState } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { getWebSocketManager } from '@/lib/websocket/WebSocketManager';
import type { ConnectionMetrics } from '@/lib/websocket/WebSocketManager';

export const WebSocketStatus = () => {
  const { status, isConnected } = useWebSocket({
    autoConnect: false, // Manual control only
  });
  const { setWebSocketConnected, connectWebSocket, disconnectWebSocket } = useDataSourceStore();
  const [metrics, setMetrics] = useState<ConnectionMetrics | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  // Sync store with WebSocket status
  useEffect(() => {
    setWebSocketConnected(isConnected);
  }, [isConnected, setWebSocketConnected]);

  // Update metrics periodically
  useEffect(() => {
    if (!isConnected) return;

    const updateMetrics = () => {
      const manager = getWebSocketManager();
      setMetrics(manager.getMetrics());
    };

    updateMetrics();
    const interval = setInterval(updateMetrics, 1000);

    return () => clearInterval(interval);
  }, [isConnected]);

  const handleConnect = async () => {
    try {
      setConnectionError(null);
      await connectWebSocket();
    } catch (error) {
      console.error('Failed to connect:', error);
      setConnectionError(error instanceof Error ? error.message : 'Connection failed');
    }
  };

  const handleDisconnect = () => {
    setConnectionError(null);
    disconnectWebSocket();
  };

  const getStatusColor = () => {
    switch (status) {
      case 'connected':
        return 'bg-green-500';
      case 'connecting':
        return 'bg-yellow-500';
      case 'error':
        return 'bg-red-500';
      default:
        return 'bg-gray-400';
    }
  };

  const getStatusText = () => {
    if (connectionError || status === 'error') {
      return 'Server Offline';
    }
    switch (status) {
      case 'connected':
        return 'Connected';
      case 'connecting':
        return 'Connecting...';
      default:
        return 'Disconnected';
    }
  };

  const formatUptime = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  };

  return (
    <div className="relative">
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/70 dark:bg-slate-800/70 backdrop-blur-sm border border-slate-200/70 dark:border-slate-700/70 cursor-pointer hover:bg-white/90 dark:hover:bg-slate-800/90 transition-colors"
        onClick={() => setShowDetails(!showDetails)}
      >
        <div className="relative">
          <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
          {isConnected && (
            <div
              className={`absolute inset-0 w-2 h-2 rounded-full ${getStatusColor()} animate-ping opacity-75`}
            />
          )}
        </div>
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {getStatusText()}
        </span>
        {metrics && isConnected && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {formatUptime(metrics.uptime)}
          </span>
        )}
      </div>

      {showDetails && (
        <div className="fixed sm:absolute right-4 sm:right-0 left-4 sm:left-auto top-20 sm:top-auto sm:mt-2 w-auto sm:w-72 bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 p-4 z-50">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              WebSocket Connection
            </h3>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowDetails(false);
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-400">Status:</span>
              <span
                className={`font-medium ${
                  isConnected
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {getStatusText()}
              </span>
            </div>

            {metrics && isConnected && (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Uptime:</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {formatUptime(metrics.uptime)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Messages:</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {metrics.messagesReceived}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Subscriptions:</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {metrics.subscriptionCount}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Refresh Interval:</span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {metrics.refreshInterval ? `${metrics.refreshInterval / 1000}s` : '60s'}
                  </span>
                </div>
              </>
            )}

            {status === 'error' && metrics && metrics.reconnectAttempts > 0 && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-400">Reconnect attempts:</span>
                <span className="font-medium text-red-600 dark:text-red-400">
                  {metrics.reconnectAttempts}
                </span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
              {isConnected ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDisconnect();
                  }}
                  className="w-full px-3 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                >
                  Disconnect
                </button>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleConnect();
                  }}
                  disabled={status === 'connecting'}
                  className="w-full px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-lg transition-colors"
                >
                  {status === 'connecting' ? 'Connecting...' : 'Connect'}
                </button>
              )}
            </div>

            {(status === 'error' || connectionError) && (
              <div className="mt-2 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
                <p className="font-medium text-sm text-red-700 dark:text-red-400 mb-1">
                  Server Not Available
                </p>
                <p className="text-xs text-red-600 dark:text-red-400 mb-2">
                  {connectionError || 'WebSocket server is not running or not reachable.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
