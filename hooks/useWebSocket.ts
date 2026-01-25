import { useEffect, useState, useCallback, useRef } from 'react';
import { getWebSocketManager, WebSocketStatus } from '@/lib/websocket/WebSocketManager';

interface UseWebSocketOptions {
  autoConnect?: boolean;
  onConnect?: () => void;
  onDisconnect?: () => void;
  onError?: (error: Error) => void;
}

/**
 * Hook for managing WebSocket connection
 */
export const useWebSocket = (options: UseWebSocketOptions = {}) => {
  const { autoConnect = false, onConnect, onDisconnect, onError } = options;
  const [status, setStatus] = useState<WebSocketStatus>('disconnected');
  const wsManager = useRef(getWebSocketManager());
  const isConnecting = useRef(false);
  const hasAutoConnected = useRef(false);

  useEffect(() => {
    const manager = wsManager.current;

    // Listen to status changes
    const unsubscribe = manager.onStatusChange((newStatus) => {
      setStatus(newStatus);

      if (newStatus === 'connected' && onConnect) {
        onConnect();
      } else if (newStatus === 'disconnected' && onDisconnect) {
        onDisconnect();
      } else if (newStatus === 'error' && onError) {
        onError(new Error('WebSocket connection error'));
      }
    });

    // Set initial status
    setStatus(manager.getStatus());

    // Auto-connect if enabled and not already connected/connecting
    if (autoConnect && !hasAutoConnected.current && !isConnecting.current) {
      const currentStatus = manager.getStatus();
      if (currentStatus !== 'connected' && currentStatus !== 'connecting') {
        hasAutoConnected.current = true;
        isConnecting.current = true;
        manager
          .connect()
          .catch((error) => {
            console.error('WebSocket auto-connect failed:', error);
            if (onError) onError(error);
          })
          .finally(() => {
            isConnecting.current = false;
          });
      }
    }

    return () => {
      unsubscribe();
    };
  }, [autoConnect, onConnect, onDisconnect, onError]);

  const connect = useCallback(async () => {
    if (isConnecting.current) {
      console.log('Connection already in progress');
      return;
    }

    try {
      isConnecting.current = true;
      await wsManager.current.connect();
    } catch (error) {
      console.error('Failed to connect:', error);
      throw error;
    } finally {
      isConnecting.current = false;
    }
  }, []);

  const disconnect = useCallback(() => {
    wsManager.current.disconnect();
    hasAutoConnected.current = false;
  }, []);

  return {
    status,
    connect,
    disconnect,
    isConnected: status === 'connected',
    isConnecting: status === 'connecting',
  };
};

/**
 * Hook for subscribing to real-time symbol updates
 */
export const useWebSocketSubscription = <T = unknown>(
  symbol: string | null,
  enabled: boolean = true,
  onError?: (error: string) => void
) => {
  const [data, setData] = useState<T | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const wsManager = useRef(getWebSocketManager());

  useEffect(() => {
    if (!symbol || !enabled) return;

    const handleUpdate = (newData: unknown) => {
      setData(newData as T);
      setLastUpdate(Date.now());
    };

    const handleError = (error: string) => {
      if (onError) {
        onError(error);
      }
    };

    const unsubscribe = wsManager.current.subscribe(symbol, handleUpdate, handleError);

    return () => {
      unsubscribe();
    };
  }, [symbol, enabled, onError]);

  return {
    data,
    lastUpdate,
  };
};

/**
 * Hook for subscribing to multiple symbols
 */
export const useWebSocketMultiSubscription = <T = unknown>(
  symbols: string[],
  enabled: boolean = true,
  onError?: (symbol: string, error: string) => void
) => {
  const [dataMap, setDataMap] = useState<Map<string, T>>(new Map());
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const wsManager = useRef(getWebSocketManager());

  useEffect(() => {
    if (!enabled || symbols.length === 0) return;

    const unsubscribers: (() => void)[] = [];

    symbols.forEach((symbol) => {
      const handleUpdate = (newData: unknown) => {
        setDataMap((prev) => {
          const next = new Map(prev);
          next.set(symbol, newData as T);
          return next;
        });
        setLastUpdate(Date.now());
      };

      const handleError = (error: string) => {
        if (onError) {
          onError(symbol, error);
        }
      };

      const unsubscribe = wsManager.current.subscribe(symbol, handleUpdate, handleError);
      unsubscribers.push(unsubscribe);
    });

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [symbols, enabled, onError]);

  return {
    dataMap,
    lastUpdate,
    getData: useCallback((symbol: string) => dataMap.get(symbol), [dataMap]),
  };
};
