/**
 * WebSocket Manager for real-time stock data updates
 * Handles connection lifecycle, reconnection, and message routing
 */

export type WebSocketStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface WebSocketMessage {
  type: 'subscribe' | 'unsubscribe' | 'update' | 'error' | 'ping' | 'pong';
  symbol?: string;
  symbols?: string[];
  data?: unknown;
  error?: string;
  timestamp?: number;
}

export interface WebSocketSubscription {
  symbol: string;
  callback: (data: unknown) => void;
}

class WebSocketManager {
  private ws: WebSocket | null = null;
  private status: WebSocketStatus = 'disconnected';
  private subscriptions: Map<string, Set<(data: unknown) => void>> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private statusListeners: Set<(status: WebSocketStatus) => void> = new Set();
  private url: string;
  private isIntentionallyClosed = false;

  constructor(url: string) {
    this.url = url;
  }

  /**
   * Connect to WebSocket server
   */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }

      this.isIntentionallyClosed = false;
      this.updateStatus('connecting');

      try {
        this.ws = new WebSocket(this.url);

        this.ws.onopen = () => {
          console.log('[WebSocket] Connected');
          this.reconnectAttempts = 0;
          this.updateStatus('connected');
          this.startHeartbeat();
          
          // Resubscribe to all symbols
          const symbols = Array.from(this.subscriptions.keys());
          if (symbols.length > 0) {
            this.send({
              type: 'subscribe',
              symbols,
            });
          }
          
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (error) => {
          console.error('[WebSocket] Error:', error);
          this.updateStatus('error');
          reject(error);
        };

        this.ws.onclose = (event) => {
          console.log('[WebSocket] Closed:', event.code, event.reason);
          this.stopHeartbeat();
          this.updateStatus('disconnected');

          if (!this.isIntentionallyClosed && this.reconnectAttempts < this.maxReconnectAttempts) {
            this.scheduleReconnect();
          }
        };
      } catch (error) {
        console.error('[WebSocket] Connection failed:', error);
        this.updateStatus('error');
        reject(error);
      }
    });
  }

  /**
   * Disconnect from WebSocket server
   */
  disconnect(): void {
    this.isIntentionallyClosed = true;
    this.stopHeartbeat();
    
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    
    this.updateStatus('disconnected');
  }

  /**
   * Subscribe to symbol updates
   */
  subscribe(symbol: string, callback: (data: unknown) => void): () => void {
    if (!this.subscriptions.has(symbol)) {
      this.subscriptions.set(symbol, new Set());
      
      // Send subscribe message if connected
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({
          type: 'subscribe',
          symbol,
        });
      }
    }

    this.subscriptions.get(symbol)!.add(callback);

    // Return unsubscribe function
    return () => this.unsubscribe(symbol, callback);
  }

  /**
   * Unsubscribe from symbol updates
   */
  unsubscribe(symbol: string, callback: (data: unknown) => void): void {
    const callbacks = this.subscriptions.get(symbol);
    if (!callbacks) return;

    callbacks.delete(callback);

    if (callbacks.size === 0) {
      this.subscriptions.delete(symbol);
      
      // Send unsubscribe message if connected
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({
          type: 'unsubscribe',
          symbol,
        });
      }
    }
  }

  /**
   * Get current connection status
   */
  getStatus(): WebSocketStatus {
    return this.status;
  }

  /**
   * Listen to status changes
   */
  onStatusChange(listener: (status: WebSocketStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  /**
   * Send message to server
   */
  private send(message: WebSocketMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(data: string): void {
    try {
      const message: WebSocketMessage = JSON.parse(data);

      switch (message.type) {
        case 'update':
          if (message.symbol && message.data) {
            this.notifySubscribers(message.symbol, message.data);
          }
          break;

        case 'error':
          console.error('[WebSocket] Server error:', message.error);
          break;

        case 'ping':
          this.send({ type: 'pong' });
          break;

        default:
          console.log('[WebSocket] Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('[WebSocket] Failed to parse message:', error);
    }
  }

  /**
   * Notify all subscribers of a symbol
   */
  private notifySubscribers(symbol: string, data: unknown): void {
    const callbacks = this.subscriptions.get(symbol);
    if (callbacks) {
      callbacks.forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error('[WebSocket] Subscriber callback error:', error);
        }
      });
    }
  }

  /**
   * Update connection status
   */
  private updateStatus(status: WebSocketStatus): void {
    this.status = status;
    this.statusListeners.forEach((listener) => {
      try {
        listener(status);
      } catch (error) {
        console.error('[WebSocket] Status listener error:', error);
      }
    });
  }

  /**
   * Schedule reconnection attempt
   */
  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
    
    setTimeout(() => {
      if (!this.isIntentionallyClosed) {
        this.connect().catch((error) => {
          console.error('[WebSocket] Reconnection failed:', error);
        });
      }
    }, delay);
  }

  /**
   * Start heartbeat to keep connection alive
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping' });
      }
    }, 30000); // 30 seconds
  }

  /**
   * Stop heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }
}

// Singleton instance
let wsManager: WebSocketManager | null = null;

export const getWebSocketManager = (url?: string): WebSocketManager => {
  if (!wsManager) {
    const wsUrl = url || process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';
    wsManager = new WebSocketManager(wsUrl);
  }
  return wsManager;
};

export default WebSocketManager;
