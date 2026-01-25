#!/bin/bash

# WebSocket Real-Time Demo Script
# This script demonstrates the WebSocket functionality

echo "╔════════════════════════════════════════════════════════════╗"
echo "║     FinBoard WebSocket Real-Time Data Demo                ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if WebSocket server is running
echo -e "${BLUE}[1/5]${NC} Checking WebSocket server..."
if lsof -Pi :3001 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} WebSocket server is running on port 3001"
else
    echo -e "${RED}✗${NC} WebSocket server is not running"
    echo -e "${YELLOW}Starting WebSocket server...${NC}"
    ./start-websocket.sh &
    sleep 3
    if lsof -Pi :3001 -sTCP:LISTEN -t >/dev/null 2>&1; then
        echo -e "${GREEN}✓${NC} WebSocket server started successfully"
    else
        echo -e "${RED}✗${NC} Failed to start WebSocket server"
        exit 1
    fi
fi
echo ""

# Check if Next.js is running
echo -e "${BLUE}[2/5]${NC} Checking Next.js application..."
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} Next.js app is running on port 3000"
else
    echo -e "${YELLOW}⚠${NC} Next.js app is not running"
    echo -e "   Start it with: ${BLUE}npm run dev${NC}"
fi
echo ""

# Test WebSocket connection
echo -e "${BLUE}[3/5]${NC} Testing WebSocket connection..."
echo -e "${YELLOW}Connecting to ws://localhost:3001...${NC}"
timeout 10 node test-websocket.js 2>&1 | head -20
echo ""

# Show server status
echo -e "${BLUE}[4/5]${NC} Server Status:"
echo -e "   WebSocket Server: ${GREEN}ws://localhost:3001${NC}"
echo -e "   Next.js App:      ${GREEN}http://localhost:3000${NC}"
echo -e "   Demo Mode:        ${YELLOW}Enabled${NC} (realistic simulated data)"
echo ""

# Instructions
echo -e "${BLUE}[5/5]${NC} How to See Real-Time Updates:"
echo ""
echo -e "   1. Open ${GREEN}http://localhost:3000${NC} in your browser"
echo -e "   2. Look for the ${GREEN}🟢 Live${NC} indicator (top-right corner)"
echo -e "   3. Click ${BLUE}\"Add Widget\"${NC} button"
echo -e "   4. Choose any widget type (Chart, Table, or Finance Card)"
echo -e "   5. Configure and add the widget"
echo -e "   6. ${YELLOW}Watch it update every 5 seconds!${NC}"
echo ""
echo -e "   ${GREEN}✓${NC} All widgets update simultaneously"
echo -e "   ${GREEN}✓${NC} No page refresh needed"
echo -e "   ${GREEN}✓${NC} Automatic reconnection if connection drops"
echo ""

# Show example symbols
echo -e "${BLUE}Try these symbols:${NC}"
echo -e "   US Market:    ${GREEN}AAPL, GOOGL, MSFT, AMZN, TSLA${NC}"
echo -e "   India Market: ${GREEN}RELIANCE, TCS, INFY, HDFCBANK${NC}"
echo ""

# Show logs
echo -e "${BLUE}Monitor WebSocket Activity:${NC}"
echo -e "   Watch server logs: ${YELLOW}tail -f <server-log-file>${NC}"
echo -e "   Browser DevTools: ${YELLOW}Network → WS → Messages${NC}"
echo ""

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  Demo Ready! Open http://localhost:3000 to see it live    ║"
echo "╚════════════════════════════════════════════════════════════╝"
