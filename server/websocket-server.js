/**
 * WebSocket Server for Real-time Stock Data
 *
 * This server provides live stock price updates via WebSocket connections.
 * It simulates real-time market data by fetching from APIs and broadcasting updates.
 */

// Load environment variables from .env.local
require('dotenv').config({ path: '.env.local' });

const WebSocket = require('ws');
const https = require('https');
const http = require('http');
const { generateStockData } = require('./demo-data-generator');

const PORT = process.env.PORT || process.env.WS_PORT || 3001;
const ALPHA_VANTAGE_KEY = process.env.ALPHA_VANTAGE_API_KEY;
const INDIANAPI_KEY = process.env.INDIANAPI_STOCK_API_KEY;
const USE_DEMO_MODE = process.env.USE_DEMO_MODE === 'true' || false;
const WS_REFRESH_INTERVAL = parseInt(process.env.WS_REFRESH_INTERVAL || '60000', 10); // Default 60 seconds

// Store active subscriptions: symbol -> Set of WebSocket clients
const subscriptions = new Map();

// Cache for stock data to avoid excessive API calls
const dataCache = new Map();
const CACHE_TTL = WS_REFRESH_INTERVAL; // Cache TTL matches refresh interval

// Create HTTP server for health checks
const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'healthy',
        uptime: process.uptime(),
        connections: subscriptions.size,
        timestamp: Date.now(),
      })
    );
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

// Create WebSocket server attached to HTTP server
const wss = new WebSocket.Server({ server });

// Start HTTP server (which includes WebSocket)
server.listen(PORT, '0.0.0.0', () => {
  console.log(`WebSocket server running on port ${PORT}`);
  console.log(`Health check available at http://0.0.0.0:${PORT}/health`);
  console.log(`Refresh interval: ${WS_REFRESH_INTERVAL}ms (${WS_REFRESH_INTERVAL / 1000}s)`);
  if (USE_DEMO_MODE) {
    console.log('⚠️  DEMO MODE ENABLED - Using simulated data');
  } else {
    console.log('📡 Using real API data (Alpha Vantage + Indian API)');
  }
});

/**
 * Fetch stock data from Alpha Vantage
 */
function fetchAlphaVantageQuote(symbol) {
  return new Promise((resolve, reject) => {
    if (!ALPHA_VANTAGE_KEY) {
      reject(new Error('ALPHA_VANTAGE_API_KEY not configured'));
      return;
    }

    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${ALPHA_VANTAGE_KEY}`;

    https
      .get(url, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            const quote = json['Global Quote'];

            if (!quote || Object.keys(quote).length === 0) {
              reject(new Error(`No data for symbol: ${symbol}`));
              return;
            }

            const stockData = {
              symbol: quote['01. symbol'],
              price: parseFloat(quote['05. price']),
              change: parseFloat(quote['09. change']),
              changePercent: parseFloat(quote['10. change percent'].replace('%', '')),
              volume: parseInt(quote['06. volume']),
              high: parseFloat(quote['03. high']),
              low: parseFloat(quote['04. low']),
              open: parseFloat(quote['02. open']),
              close: parseFloat(quote['08. previous close']),
              timestamp: Date.now(),
            };

            resolve(stockData);
          } catch (error) {
            reject(error);
          }
        });
      })
      .on('error', reject);
  });
}

/**
 * Fetch stock data from Indian API
 */
function fetchIndianAPIQuote(symbol) {
  return new Promise((resolve, reject) => {
    if (!INDIANAPI_KEY) {
      reject(new Error('INDIANAPI_STOCK_API_KEY not configured'));
      return;
    }

    // Remove exchange suffix for Indian API and determine exchange
    const exchangeMatch = symbol.match(/\.(BSE|NSE|BO|NS)$/i);
    const exchange = exchangeMatch
      ? exchangeMatch[1].toUpperCase().startsWith('B')
        ? 'BSE'
        : 'NSE'
      : 'NSE';
    const cleanSymbol = symbol.replace(/\.(BSE|NSE|BO|NS)$/i, '');
    const url = `https://stock.indianapi.in/stock?name=${encodeURIComponent(cleanSymbol)}`;

    console.log(
      `[API] Fetching Indian API data for ${symbol} (${cleanSymbol}, exchange: ${exchange})`
    );

    const options = {
      headers: {
        'x-api-key': INDIANAPI_KEY,
        Accept: 'application/json',
      },
    };

    https
      .get(url, options, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          console.log(
            `[API] Indian API response for ${symbol}: status=${res.statusCode}, length=${data.length}`
          );

          // Check HTTP status code first
          if (res.statusCode !== 200) {
            reject(new Error(`Indian API error (${res.statusCode}): ${data.substring(0, 100)}`));
            return;
          }

          try {
            const json = JSON.parse(data);

            if (!json || json.error) {
              reject(new Error(json.error || `No data for symbol: ${symbol}`));
              return;
            }

            // Extract price from nested currentPrice object
            const currentPrice = json.currentPrice || {};
            const price = parseFloat(
              currentPrice[exchange] || currentPrice.NSE || currentPrice.BSE || 0
            );

            // Extract percent change (it's at root level)
            const percentChange = parseFloat(json.percentChange || 0);

            // Calculate change from price and percent
            const change = price * (percentChange / 100);

            const stockData = {
              symbol: symbol,
              name: json.companyName || cleanSymbol,
              price: price,
              change: change,
              changePercent: percentChange,
              volume: 0, // Not available in this API response
              high: parseFloat(json.yearHigh || 0),
              low: parseFloat(json.yearLow || 0),
              open: price, // Not available, use current price
              close: price / (1 + percentChange / 100), // Calculate previous close from current price and change
              timestamp: Date.now(),
            };

            console.log(`[API] Parsed data for ${symbol}:`, JSON.stringify(stockData));

            resolve(stockData);
          } catch (error) {
            reject(error);
          }
        });
      })
      .on('error', reject);
  });
}

/**
 * Fetch stock data with optional caching
 */
async function fetchStockData(symbol, useCache = true) {
  console.log(`[fetchStockData] Starting fetch for ${symbol}, useCache=${useCache}`);

  // Use demo mode if enabled
  if (USE_DEMO_MODE) {
    console.log(`[fetchStockData] Using demo mode for ${symbol}`);
    return generateStockData(symbol);
  }

  // Check cache first only if useCache is true
  if (useCache) {
    const cached = dataCache.get(symbol);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      console.log(`[fetchStockData] Using cached data for ${symbol}`);
      return cached.data;
    }
  }

  try {
    let data;

    // Determine which API to use based on symbol
    if (symbol.match(/\.(BSE|NSE|BO|NS)$/i)) {
      console.log(`[fetchStockData] Using Indian API for ${symbol}`);
      data = await fetchIndianAPIQuote(symbol);
    } else {
      console.log(`[fetchStockData] Using Alpha Vantage for ${symbol}`);
      data = await fetchAlphaVantageQuote(symbol);
    }

    console.log(`[fetchStockData] Successfully fetched data for ${symbol}`);

    // Cache the result
    dataCache.set(symbol, {
      data,
      timestamp: Date.now(),
    });

    return data;
  } catch (error) {
    console.error(`Error fetching data for ${symbol}:`, error.message);
    throw error; // Don't fallback to demo data, let the error propagate
  }
}

/**
 * Broadcast updates to all subscribers of a symbol
 */
async function broadcastUpdate(symbol, forceFresh = false) {
  console.log(`[broadcastUpdate] Broadcasting update for ${symbol}`);
  const clients = subscriptions.get(symbol);
  if (!clients || clients.size === 0) {
    console.log(`[broadcastUpdate] No clients for ${symbol}`);
    return;
  }

  console.log(`[broadcastUpdate] ${clients.size} clients subscribed to ${symbol}`);

  try {
    // For periodic updates, always fetch fresh data (don't use cache)
    const data = await fetchStockData(symbol, !forceFresh);

    const message = JSON.stringify({
      type: 'update',
      symbol,
      data,
      timestamp: Date.now(),
    });

    console.log(`[broadcastUpdate] Sending update for ${symbol} to ${clients.size} clients`);

    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  } catch (error) {
    console.error(`[broadcastUpdate] Error for ${symbol}:`, error.message);

    const errorMessage = JSON.stringify({
      type: 'error',
      symbol,
      error: error.message,
      timestamp: Date.now(),
    });

    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(errorMessage);
      }
    });
  }
}

/**
 * Start periodic updates for a symbol
 */
function startSymbolUpdates(symbol) {
  if (subscriptions.has(symbol)) {
    const interval = setInterval(() => {
      if (!subscriptions.has(symbol) || subscriptions.get(symbol).size === 0) {
        clearInterval(interval);
        subscriptions.delete(symbol);
        dataCache.delete(symbol);
        console.log(`Stopped updates for ${symbol}`);
      } else {
        // Force fresh data on periodic updates (don't use cache)
        broadcastUpdate(symbol, true);
      }
    }, WS_REFRESH_INTERVAL);

    // Store interval ID
    subscriptions.get(symbol).interval = interval;

    // Send immediate update (force fresh data)
    broadcastUpdate(symbol, true);
  }
}

/**
 * Handle WebSocket connections
 */
wss.on('connection', (ws) => {
  console.log('Client connected');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());

      switch (data.type) {
        case 'subscribe':
          if (data.symbol) {
            handleSubscribe(ws, data.symbol);
          } else if (data.symbols && Array.isArray(data.symbols)) {
            data.symbols.forEach((symbol) => handleSubscribe(ws, symbol));
          }
          break;

        case 'unsubscribe':
          if (data.symbol) {
            handleUnsubscribe(ws, data.symbol);
          }
          break;

        case 'pong':
        case 'ping':
          // Client responded to ping or sent ping
          break;

        default:
          console.log('Unknown message type:', data.type);
      }
    } catch (error) {
      console.error('Error handling message:', error);
      ws.send(
        JSON.stringify({
          type: 'error',
          error: 'Invalid message format',
        })
      );
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected');
    // Remove client from all subscriptions
    subscriptions.forEach((clients, symbol) => {
      clients.delete(ws);
      if (clients.size === 0) {
        if (clients.interval) {
          clearInterval(clients.interval);
        }
        subscriptions.delete(symbol);
        dataCache.delete(symbol);
      }
    });
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  // Send welcome message
  ws.send(
    JSON.stringify({
      type: 'connected',
      message: 'WebSocket connection established',
      refreshInterval: WS_REFRESH_INTERVAL,
      timestamp: Date.now(),
    })
  );
});

/**
 * Handle subscribe request
 */
function handleSubscribe(ws, symbol) {
  console.log(`Client subscribing to ${symbol}`);

  const isNewSymbol = !subscriptions.has(symbol);

  if (isNewSymbol) {
    subscriptions.set(symbol, new Set());
  }

  // Add client to subscriptions BEFORE starting updates
  subscriptions.get(symbol).add(ws);

  // Now start updates if it's a new symbol (client is already in the set)
  if (isNewSymbol) {
    startSymbolUpdates(symbol);
  }

  ws.send(
    JSON.stringify({
      type: 'subscribed',
      symbol,
      timestamp: Date.now(),
    })
  );

  // Send cached data immediately if available (for existing symbols)
  if (!isNewSymbol) {
    const cached = dataCache.get(symbol);
    if (cached) {
      ws.send(
        JSON.stringify({
          type: 'update',
          symbol,
          data: cached.data,
          timestamp: Date.now(),
        })
      );
    } else {
      // No cache, fetch immediately for this client
      fetchStockData(symbol)
        .then((data) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'update',
                symbol,
                data,
                timestamp: Date.now(),
              })
            );
          }
        })
        .catch((error) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: 'error',
                symbol,
                error: error.message,
                timestamp: Date.now(),
              })
            );
          }
        });
    }
  }
}

/**
 * Handle unsubscribe request
 */
function handleUnsubscribe(ws, symbol) {
  console.log(`Client unsubscribing from ${symbol}`);

  const clients = subscriptions.get(symbol);
  if (clients) {
    clients.delete(ws);

    if (clients.size === 0) {
      if (clients.interval) {
        clearInterval(clients.interval);
      }
      subscriptions.delete(symbol);
      dataCache.delete(symbol);
    }
  }

  ws.send(
    JSON.stringify({
      type: 'unsubscribed',
      symbol,
      timestamp: Date.now(),
    })
  );
}

/**
 * Heartbeat to detect dead connections
 */
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping' }));
    }
  });
}, 30000); // Every 30 seconds

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, closing server...');

  // Force exit after 2 seconds if graceful shutdown fails
  const forceExitTimeout = setTimeout(() => {
    console.log('Forcing exit...');
    process.exit(1);
  }, 2000);

  // Close all WebSocket connections
  wss.clients.forEach((ws) => {
    ws.close();
  });

  server.close(() => {
    console.log('HTTP server closed');
    wss.close(() => {
      console.log('WebSocket server closed');
      clearTimeout(forceExitTimeout);
      process.exit(0);
    });
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, closing server...');

  // Force exit after 2 seconds if graceful shutdown fails
  const forceExitTimeout = setTimeout(() => {
    console.log('Forcing exit...');
    process.exit(1);
  }, 2000);

  // Close all WebSocket connections
  wss.clients.forEach((ws) => {
    ws.close();
  });

  server.close(() => {
    console.log('HTTP server closed');
    wss.close(() => {
      console.log('WebSocket server closed');
      clearTimeout(forceExitTimeout);
      process.exit(0);
    });
  });
});
