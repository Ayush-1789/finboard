/**
 * WebSocket Server for Real-time Stock Data
 * 
 * This server provides live stock price updates via WebSocket connections.
 * It simulates real-time market data by fetching from APIs and broadcasting updates.
 */

const WebSocket = require('ws');
const https = require('https');
const http = require('http');
const { generateStockData } = require('./demo-data-generator');

const PORT = process.env.PORT || process.env.WS_PORT || 3001;
const ALPHA_VANTAGE_KEY = process.env.ALPHA_VANTAGE_API_KEY;
const INDIANAPI_KEY = process.env.INDIANAPI_STOCK_API_KEY;
const USE_DEMO_MODE = process.env.USE_DEMO_MODE === 'true' || false;

// Store active subscriptions: symbol -> Set of WebSocket clients
const subscriptions = new Map();

// Cache for stock data to avoid excessive API calls
const dataCache = new Map();
const CACHE_TTL = 5000; // 5 seconds

// Create HTTP server for health checks
const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      status: 'healthy', 
      uptime: process.uptime(),
      connections: subscriptions.size,
      timestamp: Date.now()
    }));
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

    https.get(url, (res) => {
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
    }).on('error', reject);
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

    // Remove exchange suffix for Indian API
    const cleanSymbol = symbol.replace(/\.(BSE|NSE|BO|NS)$/i, '');
    const url = `https://stock.indianapi.in/stock?name=${encodeURIComponent(cleanSymbol)}`;

    const options = {
      headers: {
        'x-api-key': INDIANAPI_KEY,
        'Accept': 'application/json',
      },
    };

    https.get(url, options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const json = JSON.parse(data);

          if (!json || json.error) {
            reject(new Error(json.error || `No data for symbol: ${symbol}`));
            return;
          }

          const stockData = {
            symbol: symbol,
            name: json.companyName || cleanSymbol,
            price: parseFloat(json.lastPrice || json.price || 0),
            change: parseFloat(json.change || 0),
            changePercent: parseFloat(json.pChange || json.changePercent || 0),
            volume: parseInt(json.totalTradedVolume || json.volume || 0),
            high: parseFloat(json.dayHigh || json.high || 0),
            low: parseFloat(json.dayLow || json.low || 0),
            open: parseFloat(json.open || 0),
            close: parseFloat(json.previousClose || json.close || 0),
            timestamp: Date.now(),
          };

          resolve(stockData);
        } catch (error) {
          reject(error);
        }
      });
    }).on('error', reject);
  });
}

/**
 * Fetch stock data with caching
 */
async function fetchStockData(symbol) {
  // Use demo mode if enabled
  if (USE_DEMO_MODE) {
    return generateStockData(symbol);
  }
  
  // Check cache first
  const cached = dataCache.get(symbol);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    let data;
    
    // Determine which API to use based on symbol
    if (symbol.match(/\.(BSE|NSE|BO|NS)$/i)) {
      data = await fetchIndianAPIQuote(symbol);
    } else {
      data = await fetchAlphaVantageQuote(symbol);
    }

    // Cache the result
    dataCache.set(symbol, {
      data,
      timestamp: Date.now(),
    });

    return data;
  } catch (error) {
    console.error(`Error fetching data for ${symbol}:`, error.message);
    
    // Fallback to demo data on API errors
    console.log(`Using demo data for ${symbol} due to API error`);
    return generateStockData(symbol);
  }
}

/**
 * Broadcast updates to all subscribers of a symbol
 */
async function broadcastUpdate(symbol) {
  const clients = subscriptions.get(symbol);
  if (!clients || clients.size === 0) return;

  try {
    const data = await fetchStockData(symbol);

    const message = JSON.stringify({
      type: 'update',
      symbol,
      data,
      timestamp: Date.now(),
    });

    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  } catch (error) {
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
        broadcastUpdate(symbol);
      }
    }, 5000); // Update every 5 seconds

    // Store interval ID
    subscriptions.get(symbol).interval = interval;

    // Send immediate update
    broadcastUpdate(symbol);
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
          // Client responded to ping
          break;

        default:
          console.log('Unknown message type:', data.type);
      }
    } catch (error) {
      console.error('Error handling message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        error: 'Invalid message format',
      }));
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
  ws.send(JSON.stringify({
    type: 'connected',
    message: 'WebSocket connection established',
    timestamp: Date.now(),
  }));
});

/**
 * Handle subscribe request
 */
function handleSubscribe(ws, symbol) {
  console.log(`Client subscribing to ${symbol}`);

  if (!subscriptions.has(symbol)) {
    subscriptions.set(symbol, new Set());
    startSymbolUpdates(symbol);
  }

  subscriptions.get(symbol).add(ws);

  ws.send(JSON.stringify({
    type: 'subscribed',
    symbol,
    timestamp: Date.now(),
  }));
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

  ws.send(JSON.stringify({
    type: 'unsubscribed',
    symbol,
    timestamp: Date.now(),
  }));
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
  server.close(() => {
    console.log('HTTP server closed');
    wss.close(() => {
      console.log('WebSocket server closed');
      process.exit(0);
    });
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, closing server...');
  server.close(() => {
    console.log('HTTP server closed');
    wss.close(() => {
      console.log('WebSocket server closed');
      process.exit(0);
    });
  });
});
