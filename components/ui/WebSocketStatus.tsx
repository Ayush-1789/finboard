'use client';

import { useWebSocket } from '@/hooks/useWebSocket';

export const WebSocketStatus = () => {
  const { status, isConnected, connect } = useWebSocket({
    autoConnect: true,
  });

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
    switch (status) {
      case 'connected':
        return 'Live';
      case 'connecting':
        return 'Connecting...';
      case 'error':
        return 'Error';
      default:
        return 'Offline';
    }
  };

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/70 dark:bg-slate-800/70 backdrop-blur-sm border border-slate-200/70 dark:border-slate-700/70">
      <div className="relative">
        <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
        {isConnected && (
          <div className={`absolute inset-0 w-2 h-2 rounded-full ${getStatusColor()} animate-ping opacity-75`} />
        )}
      </div>
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
        {getStatusText()}
      </span>
      {status === 'error' && (
        <button
          onClick={connect}
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
        >
          Retry
        </button>
      )}
    </div>
  );
};
