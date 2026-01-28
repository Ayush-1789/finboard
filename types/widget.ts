export type WidgetType = 'table' | 'finance-card' | 'chart';

export type Market = 'in' | 'us';

export type ChartInterval = 'daily' | 'weekly' | 'monthly';
export type ChartType = 'line' | 'candlestick';

export type FinanceCardType = 'watchlist' | 'gainers' | 'performance' | 'financial';

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  description?: string;
  apiKey?: string;
  indianApiKey?: string;
  position: number;
  market?: Market;
  apiEndpoint?: string;
  refreshInterval?: number;
  config?: TableConfig | FinanceCardConfig | ChartConfig;
  visibleFields?: string[];
  sortable?: boolean;
  searchEnabled?: boolean;
  pagination?: boolean;
  layout?: 'list' | 'single' | 'grid';
}

export interface TableConfig {
  fields: string[];
  searchEnabled: boolean;
  filterEnabled: boolean;
  itemsPerPage: number;
}

export interface FinanceCardConfig {
  cardType: FinanceCardType;
  fields: string[];
  layout: 'list' | 'single' | 'grid';
}

export interface ChartConfig {
  chartType: ChartType;
  interval: ChartInterval;
  symbol: string;
  period?: number;
  changeBasis?: 'previous' | 'range';
}

export interface ApiResponse {
  data: unknown;
  timestamp: number;
}

export interface CachedData {
  data: unknown;
  timestamp: number;
  expiresAt: number;
}
