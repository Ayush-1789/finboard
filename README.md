# FinBoard - Customizable Finance Dashboard

A modern, real-time financial dashboard application built with Next.js that enables users to create and customize finance monitoring widgets with drag-and-drop functionality. This project demonstrates advanced frontend development capabilities including real-time data handling, state management, and responsive design.

## Overview

FinBoard is a comprehensive financial dashboard solution that provides users with the ability to monitor stock market data from both US (NASDAQ/NYSE) and Indian (NSE/BSE) markets. The application features a flexible widget system, multiple data source options, and real-time updates via WebSocket connections.

## Screenshots

### Dashboard with Performance Snapshot Widget (Dark Mode)
![FinBoard dashboard showing Performance Snapshot widget with Indian stocks including REDY.NS, BAJE.NS, APSE.NS, and ADEL.NS displaying prices and percentage changes in dark theme](./images/image-1.png)
*Dashboard displaying Performance Snapshot widget with real-time stock data for Indian market stocks, showing prices and percentage changes. Features dashboard templates section with India Market Pulse, US Tech Watch, and Compact Overview options.*

### Table Widget with Search and Filtering (Light Mode)
![India Movers table widget showing searchable and filterable stock data with columns for RIC, Name, Price, Change, Change %, and Volume for stocks like ADEL.NS, APLH.NS, APSE.NS, BAJA.NS, BAJE.NS, and COAL.NS](./images/image-5.png)
*Table widget displaying India Movers with advanced filtering capabilities. Features search by RIC or name, dropdown filters with operators (Contains), and sortable columns including Price, Change, Change %, and Volume. Shows real-time data for Indian stocks with color-coded positive/negative changes.*

### Finance Card Widgets with Line Chart
![Dashboard showing Top Gainers finance card widget displaying REDY.NS, BAJE.NS, APSE.NS, ADEL.NS, and TISC.NS with prices and percentage changes, alongside RELIANCE Trend line chart showing stock price movement with OHLC data](./images/image-4.png)
*Combined view of Top Gainers finance card widget and RELIANCE Trend line chart. The chart displays detailed price movement with Open (₹1,388.33), High (₹1,393.65), Low (₹1,382.18), Close (₹1,386.10), and Volume (755.87K) data. Success notification shows "Template applied - India Market Pulse has been loaded successfully".*

### Add Widget Modal
![Add New Widget modal dialog showing form fields for Market selection (India/US), Widget Type dropdown set to "Table - Trending Gainers & Losers", Widget Title field with "ABC", Description field with "XYZ", and Refresh Interval field set to 60 seconds](./images/image-3.png)
*Widget creation modal allowing users to configure new widgets. Includes market selection toggle (India/US), widget type dropdown, custom title and description fields, and refresh interval configuration with validation message.*

### Import Configuration Modal
![Import Configuration dialog showing JSON textarea with sample widget configuration including fields for id, type, title, position, refreshInterval, sortable, and coordinates](./images/image-6.png)
*Configuration import interface allowing users to paste JSON configuration data to restore dashboard layouts. Features "Load Sample" button for quick testing and Import/Cancel action buttons.*

### WebSocket Connection with Developer Tools
![Dashboard with WebSocket connection active showing "Connected" status with 4s indicator, alongside Chrome DevTools Network tab displaying WebSocket frames and messages with timing information](./images/image-10.png)
*Dashboard demonstrating active WebSocket connection with real-time data streaming. Shows India Movers table widget with live data and Chrome DevTools Network panel revealing WebSocket communication details, message payloads, and connection metrics.*

### Lighthouse Performance Metrics
![Chrome DevTools Lighthouse report showing performance scores - Performance: 95, Accessibility: 94, Best Practices: 100, SEO: 100, with detailed Performance breakdown and mobile viewport preview of the dashboard](./images/image-9.png)
*Lighthouse audit results demonstrating application performance optimization. Shows excellent scores across all metrics with Performance at 95, Accessibility at 94, and perfect scores (100) for Best Practices and SEO. Includes mobile viewport preview of the dashboard interface.*


## Core Features

### Widget Management System
- **Table Widget**: Paginated stock listings with advanced search, multi-operator filtering, and column sorting
- **Finance Card Widget**: Customizable cards displaying watchlists, market gainers, performance metrics, and financial data
- **Chart Widget**: Interactive line and candlestick charts with configurable time intervals (daily, weekly, monthly)
- **Drag-and-Drop Interface**: Intuitive widget reordering using @dnd-kit library
- **Widget Configuration**: Per-widget settings for refresh intervals, data sources, and display options

### Data Source Architecture
- **Mock Data**: Simulated market data for development and testing purposes
- **Live API Integration**: Direct API calls to Alpha Vantage (US markets) and IndianAPI (Indian markets)
- **WebSocket Real-Time Updates**: Live data streaming with 5-second update intervals
- **Manual Connection Control**: User-controlled WebSocket connections with detailed metrics

### Dashboard Customization
- **Pre-built Templates**: Quick-start dashboard layouts for common use cases
- **Export/Import Functionality**: JSON-based configuration backup and restoration
- **Persistent Storage**: Automatic saving of all configurations to browser localStorage
- **Theme Support**: Dark and light modes with system preference detection
- **Multi-Market Support**: Seamless switching between US and Indian stock markets

### Real-Time Capabilities
- **WebSocket Connection Manager**: Custom implementation with subscription-based updates
- **Connection Metrics**: Real-time display of uptime, message count, and active subscriptions
- **Intelligent Reconnection**: Configurable auto-reconnect behavior with manual override
- **Status Indicators**: Visual feedback for connection states (connected, connecting, disconnected, error)

## Technology Stack

### Frontend
- **Framework**: Next.js 16 with App Router and React 19
- **Language**: TypeScript for type safety
- **Styling**: Tailwind CSS v4
- **State Management**: Zustand with localStorage persistence
- **Data Visualization**: Chart.js with react-chartjs-2
- **Drag & Drop**: @dnd-kit (core and sortable)
- **HTTP Client**: Axios with in-memory caching

### Backend
- **WebSocket Server**: Node.js with ws library
- **Real-Time Updates**: Custom subscription-based broadcasting system
- **API Integration**: Alpha Vantage and IndianAPI services

### Development Tools
- **Linting**: ESLint 9 with Prettier integration
- **Build Tool**: Next.js built-in compiler with React Compiler optimization
- **Process Management**: Concurrently for running multiple development servers

## Installation and Setup

### Prerequisites
- Node.js 18.x or higher
- npm or yarn package manager

### Installation Steps

1. **Clone the repository and install dependencies**
```bash
npm install
```

2. **Configure environment variables**

Create a `.env.local` file in the root directory:
```env
# API Keys (optional - application defaults to mock data)
ALPHA_VANTAGE_API_KEY=your_alpha_vantage_key
INDIANAPI_STOCK_API_KEY=your_indian_api_key

# WebSocket Configuration
NEXT_PUBLIC_WS_URL=ws://localhost:3001
WS_PORT=3001
```

3. **Start the development environment**
```bash
# Option 1: Run both Next.js and WebSocket server concurrently
npm run dev:all

# Option 2: Run servers separately
npm run dev        # Next.js development server
npm run dev:ws     # WebSocket server
```

4. **Access the application**

Navigate to [http://localhost:3000](http://localhost:3000) in your web browser.

## Project Architecture

```
finboard/
├── app/                          # Next.js App Router
│   ├── layout.tsx               # Root layout with providers
│   ├── page.tsx                 # Main dashboard page
│   ├── globals.css              # Global styles
│   └── api/                     # API routes
├── components/
│   ├── dashboard/               # Dashboard-level components
│   │   ├── Header.tsx          # Data source selector and controls
│   │   ├── Dashboard.tsx       # Main dashboard container
│   │   └── AddWidgetModal.tsx  # Widget creation interface
│   ├── widgets/                # Widget implementations (lazy-loaded)
│   │   ├── TableWidget.tsx
│   │   ├── FinanceCardWidget.tsx
│   │   ├── ChartWidget.tsx
│   │   └── ConfigModal.tsx
│   ├── ui/                     # Reusable UI components
│   └── providers/              # Context providers
├── lib/
│   ├── api/                    # API service layer
│   │   ├── dataService.ts      # Unified data fetching interface
│   │   ├── alphaVantageService.ts
│   │   ├── indianApiService.ts
│   │   └── mockDataService.ts
│   ├── store/                  # Zustand state stores
│   │   ├── widgetStore.ts
│   │   ├── dataSourceStore.ts
│   │   ├── themeStore.ts
│   │   └── marketStore.ts
│   ├── websocket/              # WebSocket client
│   │   ├── WebSocketManager.ts
│   │   └── websocketService.ts
│   └── utils/                  # Utility functions
├── server/                      # WebSocket server (Node.js)
│   ├── websocket-server.js
│   └── demo-data-generator.js
├── hooks/                       # Custom React hooks
├── types/                       # TypeScript type definitions
└── scripts/                     # Utility scripts
```

## Usage Guide

### Data Source Selection

The application provides three data source options accessible via the header controls:

1. **Mock Data**: Simulated market data for testing and development
   - No API keys required
   - Instant response times
   - Realistic data patterns

2. **API Data**: Direct API calls to financial data providers
   - Real market data from Alpha Vantage and IndianAPI
   - Rate-limited based on API tier
   - Automatic rate limit detection and handling

3. **WebSocket**: Real-time streaming data
   - Live updates every 5 seconds
   - Requires WebSocket server to be running
   - Manual connection control with metrics

### Widget Operations

**Adding Widgets**
1. Click the "Add Widget" button in the dashboard header
2. Select widget type (Table, Finance Card, or Chart)
3. Configure widget settings (title, refresh interval, type-specific options)
4. Click "Add Widget" to create

**Configuring Widgets**
- Click the gear icon on any widget to access configuration
- Modify refresh intervals, data display options, and widget-specific settings
- Use the JSON Explorer to select specific data fields for display

**Reordering Widgets**
- Click and hold the drag handle (dots icon) on any widget
- Drag to the desired position
- Release to drop in place

**Removing Widgets**
- Click the trash icon on any widget to remove it from the dashboard

### WebSocket Connection Management

When WebSocket data source is selected:

1. **Connection Status Indicator**: Displays current connection state
   - Green (pulsing): Connected and receiving updates
   - Yellow: Connecting
   - Gray: Disconnected
   - Red: Connection error

2. **Connection Controls**: Click the status indicator to access
   - View connection metrics (uptime, messages received, active subscriptions)
   - Manual connect/disconnect buttons
   - Connection history and statistics

3. **Auto-Reconnect Behavior**
   - Automatically enabled when switching to WebSocket source
   - Disabled after manual disconnect
   - Re-enabled when manually reconnecting

### Dashboard Templates

Pre-configured dashboard layouts are available for quick setup:
1. Navigate to the "Dashboard Templates" section
2. Click on a template card to apply
3. Current widgets will be replaced with the template configuration

### Configuration Management

**Export Configuration**
- Click "Export" to download current dashboard configuration as JSON
- Includes all widgets, settings, and layout information

**Import Configuration**
- Click "Import" and paste a previously exported JSON configuration
- Dashboard will be restored to the imported state

## API Integration

### Supported APIs

**Alpha Vantage** (US Markets)
- Endpoint: https://www.alphavantage.co/
- Free tier: 25 API calls per day
- Provides: Real-time quotes, daily data, top gainers/losers

**IndianAPI** (Indian Markets)
- Provides: NSE/BSE stock data, market statistics
- Supports: Real-time quotes and historical data

### Rate Limit Handling

The application implements intelligent rate limit detection:
- Monitors API response codes (429, 403)
- Displays user-friendly notifications when limits are reached
- Provides option to switch to mock data when APIs are unavailable

## Deployment

### Production Deployment (Vercel + Render.com)

**Next.js Application (Vercel)**
1. Push code to GitHub repository
2. Connect repository to Vercel
3. Configure environment variables in Vercel dashboard
4. Deploy automatically on push

**WebSocket Server (Render.com)**
1. Create new Blueprint on Render.com
2. Connect GitHub repository
3. Render will detect `render.yaml` and configure automatically
4. Update `NEXT_PUBLIC_WS_URL` in Vercel to point to Render WebSocket URL
5. Redeploy Vercel application

### Production Build

```bash
npm run build      # Build Next.js application
npm start          # Start production server
npm run start:ws   # Start WebSocket server
```

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Next.js development server |
| `npm run dev:ws` | Start WebSocket server in development mode |
| `npm run dev:all` | Run both servers concurrently |
| `npm run build` | Create production build |
| `npm start` | Start production Next.js server |
| `npm run start:ws` | Start production WebSocket server |
| `npm run lint` | Run ESLint code analysis |
| `npm run format` | Format code with Prettier |
| `npm run format:check` | Check code formatting |

## Performance Optimizations

- **Lazy Loading**: Widget components loaded dynamically using `next/dynamic`
- **Code Splitting**: Separate bundles for each widget type
- **Data Caching**: In-memory cache with TTL to minimize API calls
- **Memoization**: Strategic use of `useMemo` and `useCallback` for expensive computations
- **Debounced Inputs**: 300ms debounce on search and filter inputs
- **Efficient Subscriptions**: Symbol-based WebSocket subscriptions to reduce data transfer

## State Management

The application uses Zustand for state management with four persistent stores:

| Store | Purpose | Persistence |
|-------|---------|-------------|
| `widgetStore` | Widget CRUD operations, ordering, import/export | localStorage |
| `dataSourceStore` | Data source selection, WebSocket connection state | localStorage |
| `themeStore` | Theme preference (dark/light mode) | localStorage |
| `marketStore` | Market selection (India/US) | localStorage |

## Browser Compatibility

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Development Notes

- All widget configurations persist across browser sessions via localStorage
- WebSocket server must be running for real-time data updates
- Mock data is available for development without API keys
- Rate limits are enforced by external APIs and handled gracefully by the application

## License

This project was developed as an assignment submission for educational and evaluation purposes.
