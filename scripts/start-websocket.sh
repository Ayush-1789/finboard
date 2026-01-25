#!/bin/bash

# Load environment variables from .env.local
if [ -f .env.local ]; then
  export $(cat .env.local | grep -v '^#' | xargs)
fi

# Enable demo mode to avoid API rate limits during testing
export USE_DEMO_MODE=true

# Start WebSocket server
echo "Starting WebSocket server with environment variables..."
echo "ALPHA_VANTAGE_API_KEY: ${ALPHA_VANTAGE_API_KEY:0:10}..."
echo "INDIANAPI_STOCK_API_KEY: ${INDIANAPI_STOCK_API_KEY:0:10}..."
echo "WS_PORT: ${WS_PORT:-3001}"
echo "USE_DEMO_MODE: ${USE_DEMO_MODE}"

node server/websocket-server.js
