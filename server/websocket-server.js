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
const USE_DEMO_MODE = process.env.USE_DEMO_MODE === 'true' || false;
const WS_REFRESH_INTERVAL = parseInt(process.env.WS_REFRESH_INTERVAL || '60000', 10); // Default 60 seconds

// API Key Rotator for handling multiple keys
class ApiKeyRotator {
  constructor(prefix) {
    this.keys = [];
    this.currentIndex = 0;
    this.failedKeys = new Set();
    this.lastRotation = Date.now();
    this.RESET_FAILED_KEYS_AFTER = 5 * 60 * 1000; // 5 minutes

    // Load keys from environment
    for (let i = 1; i <= 10; i++) {
      const key = process.env[`${prefix}_${i}`];
      if (key && key.trim() && key.trim().length > 0) {
        this.keys.push(key.trim());
      }
    }

    // Fallback to single key
    if (this.keys.length === 0) {
      const singleKey = process.env[prefix];
      if (singleKey && singleKey.trim() && singleKey.trim().length > 0) {
        this.keys.push(singleKey.trim());
      }
    }

    console.log(`[ApiKeyRotator] Loaded ${this.keys.length} keys for ${prefix}`);
  }

  getKey() {
    if (this.keys.length === 0) return null;

    // Reset failed keys after timeout
    if (Date.now() - this.lastRotation > this.RESET_FAILED_KEYS_AFTER) {
      console.log('[ApiKeyRotator] Timeout reached, resetting failed keys');
      this.failedKeys.clear();
      this.lastRotation = Date.now();
    }

    // Find next available key
    let attempts = 0;
    while (attempts < this.keys.length) {
      const key = this.keys[this.currentIndex];
      if (!this.failedKeys.has(key)) {
        return key;
      }
      this.currentIndex = (this.currentIndex + 1) % this.keys.length;
      attempts++;
    }

    // All keys have failed - don't reset, return null
    console.warn('[ApiKeyRotator] All keys have failed');
    return null;
  }

  rotateKey(reason) {
    if (this.keys.length === 0) return null;

    const failedKey = this.keys[this.currentIndex];
    this.failedKeys.add(failedKey);
    this.lastRotation = Date.now();

    console.log(`[ApiKeyRotator] Rotating key (reason: ${reason || 'unknown'})`);
    console.log(`[ApiKeyRotator] Failed keys: ${this.failedKeys.size}/${this.keys.length}`);

    this.currentIndex = (this.currentIndex + 1) % this.keys.length;
    return this.getKey();
  }

  getAvailableCount() {
    // Don't reset failed keys when just checking count
    return this.keys.length - this.failedKeys.size;
  }
}

const alphaVantageRotator = new ApiKeyRotator('ALPHA_VANTAGE_API_KEY');
const indianApiRotator = new ApiKeyRotator('INDIANAPI_STOCK_API_KEY');

// Request queue for Alpha Vantage to respect 1 req/sec limit
const alphaVantageQueue = [];
let alphaVantageProcessing = false;
let lastAlphaVantageRequest = 0;
const ALPHA_VANTAGE_MIN_INTERVAL = 1100; // 1.1 seconds between requests

async function queueAlphaVantageRequest(symbol) {
  return new Promise((resolve, reject) => {
    alphaVantageQueue.push({ symbol, resolve, reject });
    processAlphaVantageQueue();
  });
}

async function processAlphaVantageQueue() {
  if (alphaVantageProcessing || alphaVantageQueue.length === 0) {
    return;
  }

  alphaVantageProcessing = true;

  while (alphaVantageQueue.length > 0) {
    const now = Date.now();
    const timeSinceLastRequest = now - lastAlphaVantageRequest;

    if (timeSinceLastRequest < ALPHA_VANTAGE_MIN_INTERVAL) {
      await new Promise((resolve) =>
        setTimeout(resolve, ALPHA_VANTAGE_MIN_INTERVAL - timeSinceLastRequest)
      );
    }

    const request = alphaVantageQueue.shift();
    if (request) {
      lastAlphaVantageRequest = Date.now();
      try {
        const data = await fetchAlphaVantageQuoteInternal(request.symbol);
        request.resolve(data);
      } catch (error) {
        request.reject(error);
      }
    }
  }

  alphaVantageProcessing = false;
}

/**
 * Fetch stock data from Alpha Vantage (queued to respect rate limits)
 */
function fetchAlphaVantageQuote(symbol) {
  return queueAlphaVantageRequest(symbol);
}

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
  console.log(`Alpha Vantage: ${alphaVantageRotator.keys.length} keys loaded`);
  console.log(`Indian API: ${indianApiRotator.keys.length} keys loaded`);
  if (USE_DEMO_MODE) {
    console.log('⚠️  DEMO MODE ENABLED - Using simulated data');
  } else {
    console.log('📡 Using real API data (Alpha Vantage + Indian API)');
  }
});

/**
 * Internal Alpha Vantage fetch (called by queue)
 */
function fetchAlphaVantageQuoteInternal(symbol) {
  return new Promise((resolve, reject) => {
    const apiKey = alphaVantageRotator.getKey();

    if (!apiKey) {
      reject(new Error('ALPHA_VANTAGE_API_KEY not configured or all keys are rate limited'));
      return;
    }

    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${apiKey}`;

    https
      .get(url, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          console.log(
            `[Alpha Vantage] Response for ${symbol}: status=${res.statusCode}, length=${data.length}`
          );

          try {
            const json = JSON.parse(data);

            // Log the response structure for debugging
            console.log(
              `[Alpha Vantage] Response keys for ${symbol}:`,
              Object.keys(json).join(', ')
            );

            // Check for rate limit or errors (Note, Error Message, or Information)
            if (json.Note || json['Error Message'] || json.Information) {
              const errorMsg = json.Note || json['Error Message'] || json.Information;
              console.log(`[Alpha Vantage] Error/Note/Info for ${symbol}:`, errorMsg);

              // Check if it's a rate limit message
              if (
                errorMsg.includes('rate limit') ||
                errorMsg.includes('premium') ||
                errorMsg.includes('sparingly') ||
                errorMsg.includes('per second')
              ) {
                console.log('[Alpha Vantage] Rate limit hit, rotating key...');

                // Check if we have more keys available BEFORE rotating
                const availableBefore = alphaVantageRotator.getAvailableCount();
                if (availableBefore <= 1) {
                  // This is the last available key, don't retry
                  console.error('[Alpha Vantage] Last key is rate limited, stopping retries');
                  reject(new Error('Alpha Vantage: All API keys are rate limited'));
                  return;
                }

                const nextKey = alphaVantageRotator.rotateKey('rate limit');

                if (nextKey) {
                  console.log('[Alpha Vantage] Retrying with next available key...');
                  // Retry with next key
                  fetchAlphaVantageQuoteInternal(symbol).then(resolve).catch(reject);
                  return;
                } else {
                  console.error('[Alpha Vantage] No more keys available, stopping retries');
                  reject(new Error('Alpha Vantage: All API keys are rate limited'));
                  return;
                }
              }
              reject(new Error(errorMsg));
              return;
            }

            const quote = json['Global Quote'];

            if (!quote || Object.keys(quote).length === 0) {
              console.log(
                `[Alpha Vantage] Empty quote data for ${symbol}, full response:`,
                JSON.stringify(json).substring(0, 200)
              );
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

            console.log(`[Alpha Vantage] Successfully parsed data for ${symbol}`);
            resolve(stockData);
          } catch (error) {
            console.error(`[Alpha Vantage] Parse error for ${symbol}:`, error.message);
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
    const apiKey = indianApiRotator.getKey();

    if (!apiKey) {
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
        'x-api-key': apiKey,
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
            // Check for rate limit (429)
            if (res.statusCode === 429) {
              console.log('[Indian API] Rate limit hit, rotating key...');
              const nextKey = indianApiRotator.rotateKey('rate limit');

              // Only retry if we have available keys (not all failed)
              if (nextKey && indianApiRotator.getAvailableCount() > 0) {
                console.log('[Indian API] Retrying with next available key...');
                // Retry with next key
                fetchIndianAPIQuote(symbol).then(resolve).catch(reject);
                return;
              } else {
                console.error('[Indian API] All keys are rate limited, stopping retries');
                reject(
                  new Error(`Indian API error (${res.statusCode}): All API keys are rate limited`)
                );
                return;
              }
            }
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
