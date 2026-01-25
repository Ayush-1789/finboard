# FinBoard - Customizable Finance Dashboard

A modern, responsive financial dashboard built with Next.js that allows users to create and customize real-time finance monitoring widgets with drag-and-drop functionality.

## Features

### Core Features
- **Widget Management**: Add, remove, and rearrange widgets with drag-and-drop
- **Real-Time Updates**: WebSocket-powered live data updates every 5 seconds
- **Manual WebSocket Control**: Connect/disconnect controls with connection metrics
- **Three Data Sources**: Mock data, Live API, or WebSocket real-time
- **Three Widget Types**:
  - **Table Widget**: Paginated stock list with search, multi-operator filtering, and sorting
  - **Finance Cards**: Watchlist, Market Gainers, Performance, and Financial Data views
  - **Chart Widget**: Interactive line and candlestick charts with customizable time intervals
- **Interactive JSON Explorer**: Dynamic field selection with dual view modes
- **Dashboard Templates**: Pre-built layouts for quick onboarding
- **Multi-Market Support**: India (NSE/BSE with INR) and US (NASDAQ/NYSE with USD)
- **Data Persistence**: All configurations saved to localStorage
- **Export/Import**: Backup and restore dashboard configurations as JSON
- **Dark/Light Theme**: System preference detection with manual toggle
- **Responsive Design**: Mobile-first, works on all screen sizes

### Real-Time Data
- Three data source options: Mock, API, WebSocket
- Manual WebSocket connection controls
- Connection metrics (uptime, messages, subscriptions)
- Live updates every 5 seconds across all widgets
- Connection status indicator with expandable details
- Intelligent auto-reconnect (disabled on manual disconnect)
- Support for Alpha Vantage API and Indian API

## Tech Stack

- **Framework**: Next.js 16 with App Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **State Management**: Zustand (4 stores with localStorage persistence)
- **Real-Time**: WebSocket (ws library) with custom connection manager
- **Data Visualization**: Chart.js with react-chartjs-2
- **Drag & Drop**: @dnd-kit
- **API Client**: Axios with in-memory caching

## Project Structure

```
finboard/
├── app/                    # Next.js App Router
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css
│   └── api/
├── server/                 # WebSocket server
│   ├── websocket-server.js
│   ├── demo-data-generator.js
│   └── package.json
├── components/
│   ├── dashboard/          # Dashboard components
│   ├── widgets/            # Widget components (lazy loaded)
│   └── ui/                 # Reusable UI components
├── lib/
│   ├── websocket/          # WebSocket client manager
│   ├── store/              # Zustand state management
│   ├── api/                # API services
│   └── utils/              # Utility functions
├── hooks/                  # Custom React hooks
├── types/                  # TypeScript definitions
├── docs/                   # Documentation
│   ├── RENDER_DEPLOYMENT.md
│   ├── WEBSOCKET_SETUP.md
│   └── TESTING_GUIDE.md
└── scripts/                # Utility scripts
    ├── start-websocket.sh
    └── test-websocket.js
```

## Getting Started

### Prerequisites

- Node.js 18.x or higher
- npm or yarn

### Installation

```bash
npm install
```

### Environment Setup

Create `.env.local` file:

```env
# API Keys (optional - falls back to demo data)
ALPHA_VANTAGE_API_KEY=your_key_here
INDIANAPI_STOCK_API_KEY=your_key_here

# WebSocket Configuration
NEXT_PUBLIC_WS_URL=ws://localhost:3001
WS_PORT=3001
```

### Development

#### Option 1: Run Both Servers Together
```bash
npm run dev:all
```

#### Option 2: Run Separately
```bash
# Terminal 1: WebSocket server
./scripts/start-websocket.sh

# Terminal 2: Next.js app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Production Build

```bash
npm run build
npm start
```

## Deployment

### Deploy to Vercel + Render.com (Free)

The Next.js app deploys to Vercel, and the WebSocket server deploys to Render.com.

**Quick Start:**

1. Push code to GitHub
2. Deploy Next.js to Vercel (automatic)
3. Deploy WebSocket to Render.com:
   - Go to https://render.com
   - Click "New +" → "Blueprint"
   - Connect your GitHub repository
   - Render will detect `render.yaml` and deploy automatically
4. Update Vercel environment variable:
   ```
   NEXT_PUBLIC_WS_URL=wss://your-service.onrender.com
   ```
5. Redeploy Vercel app

**Detailed Guide:** See [docs/RENDER_DEPLOYMENT.md](docs/RENDER_DEPLOYMENT.md)

## Usage

### Data Source Selection

The header provides three data source options:

1. **Mock Data** (Gray button)
   - Uses simulated data for testing
   - No API keys required
   - Instant response
   - Best for development and demos

2. **API Data** (Green button)
   - Direct API calls to Alpha Vantage and Indian API
   - Real market data
   - Rate limited (25 calls/day for free tier)
   - Best for accurate data without WebSocket server

3. **WebSocket Data** (Blue button)
   - Real-time updates via WebSocket server
   - Live data every 5 seconds
   - Requires WebSocket server running
   - Best for live monitoring

### WebSocket Connection Controls

When WebSocket source is selected, a connection status indicator appears:

**Connecting:**
1. Click "WebSocket" button in header
2. Connection automatically initiates
3. Status shows "Connecting..." (yellow)

**Connected:**
- Green pulsing indicator
- Click to view connection details:
  - Uptime
  - Messages received
  - Active subscriptions
- Click "Disconnect" to close connection

**Disconnected:**
- Gray indicator
- Click to view details
- Click "Connect" to reconnect

See [docs/WEBSOCKET_CONTROLS_GUIDE.md](docs/WEBSOCKET_CONTROLS_GUIDE.md) for detailed guide.

### Adding Widgets

1. Click "Add Widget" button
2. Select widget type (Table, Finance Card, or Chart)
3. Configure title, refresh interval, and type-specific options
4. Click "Add Widget"

### Using Templates

1. Scroll to "Dashboard Templates" section
2. Click on a template card to apply it
3. Existing widgets will be replaced with the template layout

### Reordering Widgets

- Click and drag the handle (dots icon) on any widget
- Drop in the desired position

### Configuring Widgets

- Click the gear icon on any widget to open configuration
- Use JSON Explorer to select fields (Grid View or JSON View)
- Toggle widget-specific features (sorting, search, pagination)
- Set refresh intervals (0 to disable, minimum 10 seconds)
- Switch between India/US markets

### Export/Import

- **Export**: Downloads current dashboard configuration as JSON
- **Import**: Paste JSON configuration to restore a dashboard

## Real-Time WebSocket

### Data Source Architecture

The application uses a hybrid architecture with three distinct data sources:

1. **Mock Data**: Simulated data for testing (no API calls)
2. **API Data**: Direct API calls with polling (rate limited)
3. **WebSocket Data**: Real-time updates via WebSocket server

**Key Principle**: No automatic fallbacks. Users explicitly choose their data source.

### Connection Status

The WebSocket status indicator shows:
- **Connected** (green with pulse): Active connection, receiving updates
- **Connecting...** (yellow): Connection attempt in progress
- **Disconnected** (gray): No active connection
- **Error** (red): Connection failed

Click the indicator to view detailed metrics:
- Connection uptime
- Messages received
- Active subscriptions
- Connect/Disconnect buttons

### Manual Control

**Connect:**
- Click "WebSocket" button in header (auto-connects)
- Or click status indicator → "Connect" button

**Disconnect:**
- Click status indicator → "Disconnect" button
- Auto-reconnect is disabled after manual disconnect

**Reconnect:**
- Click status indicator → "Connect" button
- Auto-reconnect is re-enabled

### Testing WebSocket

```bash
node scripts/test-websocket.js
```

### Local Development

The WebSocket server runs on port 3001 by default. All widgets automatically connect and subscribe to their respective symbols.

### Production

In production, the WebSocket server runs on Render.com with secure WebSocket (wss://) connections.

## Performance Optimizations

- **Lazy Loading**: Widget components loaded dynamically with `next/dynamic`
- **Code Splitting**: Each widget type bundled separately
- **Client-Side Rendering**: Widgets use CSR for interactivity
- **Data Caching**: In-memory cache with TTL to reduce API calls
- **Memoization**: `useMemo` and `useCallback` for expensive computations
- **Debounced Search**: 300ms debounce on search inputs
- **WebSocket Subscriptions**: Efficient symbol-based subscriptions

## State Management

Four Zustand stores handle application state:

| Store             | Purpose                                      | Persisted |
| ----------------- | -------------------------------------------- | --------- |
| `widgetStore`     | Widget CRUD, ordering, import/export         | Yes       |
| `themeStore`      | Dark/light theme                             | Yes       |
| `dataSourceStore` | Data source selection, WebSocket control     | Yes       |
| `marketStore`     | India/US market selection                    | Yes       |

### Data Source Store

The `dataSourceStore` manages:
- Current data source (`'mock' | 'alpha' | 'websocket'`)
- WebSocket connection state
- Connect/disconnect methods
- Auto-connect when switching to WebSocket source

## API Integration

The app supports multiple data sources with automatic fallback:

1. **Live APIs**: Alpha Vantage (US), IndianAPI (India)
2. **Demo Data**: Realistic simulated data when APIs unavailable

Rate limit detection automatically switches to demo data when API limits are reached.

## Documentation

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) - Deploy to Vercel + Render.com

## Scripts

- `npm run dev` - Start Next.js development server
- `npm run dev:ws` - Start WebSocket server
- `npm run dev:all` - Start both servers
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

## Browser Support

- Chrome, Firefox, Safari, Edge (latest versions)

## License

This project was created for educational purposes as part of an assignment.
