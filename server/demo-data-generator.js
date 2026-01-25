/**
 * Demo Data Generator for WebSocket Server
 * Generates realistic stock data when APIs are rate-limited
 */

// Base prices for common symbols
const basePrices = {
  // US Stocks
  AAPL: 175.5,
  GOOGL: 140.25,
  MSFT: 380.75,
  AMZN: 155.3,
  TSLA: 245.6,
  META: 485.2,
  NVDA: 725.4,
  NFLX: 485.9,

  // Indian Stocks
  'RELIANCE.BSE': 2850.5,
  'TCS.BSE': 3650.75,
  'INFY.BSE': 1520.3,
  'HDFCBANK.BSE': 1680.9,
  'ICICIBANK.BSE': 1125.4,
  'ITC.BSE': 425.6,
  'SBIN.BSE': 785.2,
  'LT.BSE': 3450.8,
};

// Store last generated data for each symbol
const lastData = new Map();

/**
 * Generate realistic stock data with small random changes
 */
function generateStockData(symbol) {
  const basePrice = basePrices[symbol] || 100;
  const last = lastData.get(symbol);

  let price, open, high, low, close;

  if (last) {
    // Generate small random change (-2% to +2%)
    const changePercent = (Math.random() - 0.5) * 4;
    const change = last.price * (changePercent / 100);
    price = Math.max(1, last.price + change);

    // Update high/low based on new price
    high = Math.max(last.high, price * (1 + Math.random() * 0.01));
    low = Math.min(last.low, price * (1 - Math.random() * 0.01));
    open = last.open;
    close = price;
  } else {
    // First time - initialize with base price
    price = basePrice * (0.95 + Math.random() * 0.1); // ±5% variation
    open = price * (0.98 + Math.random() * 0.04);
    high = price * (1 + Math.random() * 0.02);
    low = price * (1 - Math.random() * 0.02);
    close = price;
  }

  const previousClose = last ? last.close : open;
  const change = price - previousClose;
  const changePercent = (change / previousClose) * 100;

  const volume = Math.floor(1000000 + Math.random() * 9000000);

  const stockData = {
    symbol,
    name: getStockName(symbol),
    price: parseFloat(price.toFixed(2)),
    change: parseFloat(change.toFixed(2)),
    changePercent: parseFloat(changePercent.toFixed(2)),
    volume,
    high: parseFloat(high.toFixed(2)),
    low: parseFloat(low.toFixed(2)),
    open: parseFloat(open.toFixed(2)),
    close: parseFloat(close.toFixed(2)),
    timestamp: Date.now(),
  };

  // Store for next iteration
  lastData.set(symbol, stockData);

  return stockData;
}

/**
 * Get stock name from symbol
 */
function getStockName(symbol) {
  const names = {
    AAPL: 'Apple Inc.',
    GOOGL: 'Alphabet Inc.',
    MSFT: 'Microsoft Corporation',
    AMZN: 'Amazon.com Inc.',
    TSLA: 'Tesla Inc.',
    META: 'Meta Platforms Inc.',
    NVDA: 'NVIDIA Corporation',
    NFLX: 'Netflix Inc.',
    'RELIANCE.BSE': 'Reliance Industries Ltd.',
    'TCS.BSE': 'Tata Consultancy Services Ltd.',
    'INFY.BSE': 'Infosys Ltd.',
    'HDFCBANK.BSE': 'HDFC Bank Ltd.',
    'ICICIBANK.BSE': 'ICICI Bank Ltd.',
    'ITC.BSE': 'ITC Ltd.',
    'SBIN.BSE': 'State Bank of India',
    'LT.BSE': 'Larsen & Toubro Ltd.',
  };

  return names[symbol] || symbol;
}

/**
 * Reset data for a symbol (useful for testing)
 */
function resetSymbol(symbol) {
  lastData.delete(symbol);
}

/**
 * Clear all stored data
 */
function clearAll() {
  lastData.clear();
}

module.exports = {
  generateStockData,
  resetSymbol,
  clearAll,
};
