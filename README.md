# FinBoard - Customizable Finance Dashboard

A modern, responsive financial dashboard built with Next.js that allows users to create and customize real-time finance monitoring widgets with drag-and-drop functionality.

## Features

- **Widget Management**: Add, remove, and rearrange widgets with drag-and-drop
- **Three Widget Types**:
  - **Table Widget**: Paginated stock list with search, multi-operator filtering (=, <, >), and sorting
  - **Finance Cards**: Watchlist, Market Gainers, Performance, and Financial Data views
  - **Chart Widget**: Interactive line and candlestick charts with customizable time intervals
- **Interactive JSON Explorer**: Dynamic field selection with dual view modes
  - Grid View: Visual card-based field selection with type indicators
  - JSON View: Live API response structure in expandable tree format
  - Toggle between views to understand data structure while selecting fields
- **Dashboard Templates**: Pre-built layouts for quick onboarding (India Market Pulse, US Tech Watch, Compact Overview)
- **Multi-Market Support**: India (NSE/BSE with INR) and US (NASDAQ/NYSE with USD)
- **Data Sources**: Alpha Vantage API, IndianAPI, with automatic fallback to mock data
- **Real-time Updates**: Configurable auto-refresh intervals
- **Data Persistence**: All configurations saved to localStorage
- **Export/Import**: Backup and restore dashboard configurations as JSON
- **Dark/Light Theme**: System preference detection with manual toggle in header
- **Responsive Design**: Mobile-first, works on all screen sizes

## Tech Stack

- **Framework**: Next.js 16 with App Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **State Management**: Zustand (4 stores with localStorage persistence)
- **Data Visualization**: Chart.js with react-chartjs-2
- **Drag & Drop**: @dnd-kit
- **API Client**: Axios with in-memory caching

## Project Structure

```
finboard/
├── app/                    # Next.js App Router
│   ├── layout.tsx          # Root layout with metadata
│   ├── page.tsx            # Main dashboard page
│   ├── globals.css         # Global styles & Tailwind
│   └── api/                # API routes
├── components/
│   ├── dashboard/          # Dashboard components
│   │   ├── Dashboard.tsx   # Main dashboard with DnD & templates
│   │   ├── Header.tsx      # App header with controls
│   │   └── AddWidgetModal.tsx
│   ├── widgets/            # Widget components (lazy loaded)
│   │   ├── TableWidget.tsx
│   │   ├── FinanceCardWidget.tsx
│   │   ├── ChartWidget.tsx
│   │   └── ConfigModal.tsx  # JSON Explorer with dual view modes
│   └── ui/                 # Reusable UI components
│       ├── Button.tsx
│       ├── Card.tsx
│       ├── Input.tsx       # Includes custom animated Select
│       ├── Modal.tsx
│       ├── Loading.tsx
│       ├── ErrorDisplay.tsx
│       └── ErrorBoundary.tsx
├── lib/
│   ├── store/              # Zustand state management
│   │   ├── widgetStore.ts  # Widget CRUD & persistence
│   │   ├── themeStore.ts   # Theme management
│   │   ├── dataSourceStore.ts  # Mock/Live toggle
│   │   └── marketStore.ts  # India/US market selection
│   ├── api/                # API services
│   │   ├── dataService.ts  # Unified data fetching
│   │   ├── alphaVantageService.ts
│   │   ├── indianApiService.ts
│   │   └── mockDataService.ts
│   └── utils/              # Utility functions
├── hooks/                  # Custom React hooks
│   └── useStockData.ts     # Data fetching hooks
└── types/                  # TypeScript definitions
```

## Getting Started

### Prerequisites

- Node.js 18.x or higher
- npm or yarn

### Installation

```bash
cd finboard
npm install
```

### Environment Setup

```bash
cp .env.example .env.local
```

Add your API keys (optional - falls back to mock data):

```
NEXT_PUBLIC_ALPHA_VANTAGE_API_KEY=your_key_here
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Production Build

```bash
npm run build
npm start
```

## Usage

### Adding Widgets

1. Click "Add Widget" button
2. Select widget type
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
- **Field Selection with JSON Explorer**:
  - Grid View: Visual card-based selection with field types
  - JSON View: Interactive tree showing live API response structure
  - Toggle between views to understand data while selecting fields
  - Checkboxes to select/deselect fields in both views
  - Quick actions: Select All / Deselect All
- Toggle widget-specific features (sorting, search, pagination)
- Set refresh intervals (0 to disable, minimum 10 seconds)
- Switch between India/US markets
- Configure chart intervals and change basis
- Adjust card layouts (grid, list, single)

### Export/Import

- **Export**: Downloads current dashboard configuration as JSON
- **Import**: Paste JSON configuration to restore a dashboard

## Performance Optimizations

- **Lazy Loading**: Widget components loaded dynamically with `next/dynamic`
- **Code Splitting**: Each widget type bundled separately
- **Client-Side Rendering**: Widgets use CSR for interactivity
- **Data Caching**: In-memory cache with TTL to reduce API calls
- **Memoization**: `useMemo` and `useCallback` for expensive computations
- **Debounced Search**: 300ms debounce on search inputs

## State Management

Four Zustand stores handle application state:

| Store             | Purpose                              | Persisted |
| ----------------- | ------------------------------------ | --------- |
| `widgetStore`     | Widget CRUD, ordering, import/export | Yes       |
| `themeStore`      | Dark/light theme                     | Yes       |
| `dataSourceStore` | Mock/Live data toggle                | Yes       |
| `marketStore`     | India/US market selection            | Yes       |

## API Integration

The app supports multiple data sources with automatic fallback:

1. **Live APIs**: Alpha Vantage (US), IndianAPI (India)
2. **Mock Data**: Realistic demo data when APIs unavailable

Rate limit detection automatically switches to mock data when API limits are reached.

## Browser Support

- Chrome, Firefox, Safari, Edge (latest versions)

## License

This project was created for educational purposes as part of an assignment.
