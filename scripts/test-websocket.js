/**
 * Simple WebSocket client test script
 * Tests connection and subscription to stock symbols
 */

const WebSocket = require('ws');

const WS_URL = 'ws://localhost:3001';
const TEST_SYMBOLS = ['AAPL', 'GOOGL', 'RELIANCE.BSE'];

console.log('🔌 Connecting to WebSocket server...');
const ws = new WebSocket(WS_URL);

ws.on('open', () => {
  console.log('✅ Connected to WebSocket server');
  
  // Subscribe to test symbols
  console.log(`📡 Subscribing to symbols: ${TEST_SYMBOLS.join(', ')}`);
  ws.send(JSON.stringify({
    type: 'subscribe',
    symbols: TEST_SYMBOLS
  }));
});

ws.on('message', (data) => {
  try {
    const message = JSON.parse(data.toString());
    
    switch (message.type) {
      case 'connected':
        console.log('🎉', message.message);
        break;
        
      case 'subscribed':
        console.log(`✓ Subscribed to ${message.symbol}`);
        break;
        
      case 'update':
        console.log(`\n📊 Update for ${message.symbol}:`);
        console.log(`   Price: $${message.data.price}`);
        console.log(`   Change: ${message.data.change >= 0 ? '+' : ''}${message.data.change} (${message.data.changePercent}%)`);
        console.log(`   Volume: ${message.data.volume?.toLocaleString() || 'N/A'}`);
        break;
        
      case 'error':
        console.error(`❌ Error for ${message.symbol || 'unknown'}:`, message.error);
        break;
        
      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;
        
      default:
        console.log('📨 Message:', message);
    }
  } catch (error) {
    console.error('Failed to parse message:', error);
  }
});

ws.on('error', (error) => {
  console.error('❌ WebSocket error:', error.message);
});

ws.on('close', (code, reason) => {
  console.log(`\n🔌 Connection closed (code: ${code}, reason: ${reason || 'none'})`);
  process.exit(0);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n👋 Closing connection...');
  ws.close();
});

// Run for 30 seconds then exit
setTimeout(() => {
  console.log('\n\n⏱️  Test completed (30 seconds)');
  ws.close();
}, 30000);

console.log('⏳ Waiting for updates... (Press Ctrl+C to stop)');
