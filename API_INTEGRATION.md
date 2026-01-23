# API Integration Guide

## Current Status

The application currently uses **mock data** by default. This allows you to explore all features without needing API keys or worrying about rate limits.

## Available API Providers

### 1. Alpha Vantage (Implemented)

**Free Tier:**
- 25 API requests per day
- 5 API requests per minute
- No credit card required

**Get Your API Key:**
1. Visit: https://www.alphavantage.co/support/#api-key
2. Enter your email
3. Receive API key instantly
4. Free forever (with limitations)

**Setup:**
```bash
# Add to .env.local
NEXT_PUBLIC_ALPHA_VANTAGE_API_KEY=your_key_here
```

**Endpoints Available:**
- Real-time quotes
- Daily/Intraday time series
- Top gainers/losers
- Symbol search

### 2. Finnhub (Ready to Implement)

**Free Tier:**
- 60 API calls/minute
- Real-time data
- No credit card required

**Get Your API Key:**
1. Visit: https://finnhub.io/register
2. Sign up for free account
3. Get instant API key

**Implementation:**
```typescript
// Create lib/api/finnhubService.ts
import ApiClient from './apiClient';

const API_KEY = process.env.NEXT_PUBLIC_FINNHUB_API_KEY || '';
const BASE_URL = 'https://finnhub.io/api/v1';

class FinnhubService {
  private client: ApiClient;

  constructor() {
    this.client = new ApiClient(BASE_URL, API_KEY);
  }

  async getQuote(symbol: string) {
    return this.client.get(`/quote?symbol=${symbol}`);
  }
}

export const finnhubService = new FinnhubService();
```

### 3. Yahoo Finance (Via RapidAPI)

**Free Tier:**
- 500 requests/month
- Real-time quotes
- Historical data

**Get Your API Key:**
1. Visit: https://rapidapi.com/apidojo/api/yahoo-finance1
2. Sign up and subscribe to free tier
3. Get API key from dashboard

## Switching from Mock to Real Data

### Option 1: Global Switch

Update `lib/api/index.ts`:

```typescript
// Create this file
export { alphaVantageService as dataService } from './alphaVantageService';
// or
// export { mockDataService as dataService } from './mockDataService';
```

Then in widgets:
```typescript
import { dataService } from '@/lib/api';

const data = await dataService.getQuote(symbol);
```

### Option 2: Per-Widget Switch

Update each widget component:

```typescript
// Before (Mock Data)
import { mockDataService } from '@/lib/api/mockDataService';
const data = await mockDataService.getQuote(symbol);

// After (Real API)
import { alphaVantageService } from '@/lib/api/alphaVantageService';
const data = await alphaVantageService.getQuote(symbol);
```

### Option 3: Environment-Based

```typescript
const USE_MOCK_DATA = process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true';

const dataService = USE_MOCK_DATA 
  ? mockDataService 
  : alphaVantageService;
```

## Rate Limit Handling

### Built-in Protections

1. **Caching**: 5-minute cache reduces API calls by ~80%
2. **Configurable Refresh**: Set longer intervals for less frequent updates
3. **Debouncing**: Search inputs debounced to 300ms

### Best Practices

```typescript
// Increase cache TTL for free tier
cacheManager.set(key, data, 10 * 60 * 1000); // 10 minutes

// Set longer refresh intervals
refreshInterval={120000} // 2 minutes instead of 1

// Use mock data for development
const isDevelopment = process.env.NODE_ENV === 'development';
const service = isDevelopment ? mockDataService : alphaVantageService;
```

### Handling Rate Limit Errors

The API client automatically handles rate limit errors:

```typescript
try {
  const data = await alphaVantageService.getQuote(symbol);
} catch (error) {
  if (error.statusCode === 429) {
    // Rate limit exceeded
    console.log('Rate limit exceeded, using cached data');
    // Fallback to cache or mock data
  }
}
```

## API Response Formats

### Alpha Vantage Quote Response
```json
{
  "Global Quote": {
    "01. symbol": "AAPL",
    "05. price": "150.00",
    "09. change": "2.50",
    "10. change percent": "1.69%"
  }
}
```

### Mock Data Response
```json
{
  "symbol": "AAPL",
  "name": "Apple Inc.",
  "price": 150.00,
  "change": 2.50,
  "changePercent": 1.69
}
```

### Data Transformation

The services automatically transform API responses to our standard format:

```typescript
// Input: Alpha Vantage format
// Output: StockData format
{
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume?: number;
  marketCap?: number;
}
```

## Adding New API Providers

### Step 1: Create Service File

```typescript
// lib/api/newService.ts
import ApiClient from './apiClient';
import type { StockData } from '@/types/api';

const API_KEY = process.env.NEXT_PUBLIC_NEW_API_KEY || '';
const BASE_URL = 'https://api.example.com';

class NewService {
  private client: ApiClient;

  constructor() {
    this.client = new ApiClient(BASE_URL, API_KEY);
  }

  async getQuote(symbol: string): Promise<StockData> {
    const data = await this.client.get(`/quote/${symbol}`);
    
    return {
      symbol: data.ticker,
      name: data.company_name,
      price: data.current_price,
      change: data.price_change,
      changePercent: data.percent_change,
    };
  }
}

export const newService = new NewService();
```

### Step 2: Add Environment Variable

```bash
# .env.local
NEXT_PUBLIC_NEW_API_KEY=your_key_here
```

### Step 3: Update Widgets

```typescript
import { newService } from '@/lib/api/newService';

const data = await newService.getQuote(symbol);
```

## Testing API Integration

### 1. Test with Demo Key

Alpha Vantage provides a demo key that works for testing:

```bash
NEXT_PUBLIC_ALPHA_VANTAGE_API_KEY=demo
```

### 2. Monitor API Usage

Check Alpha Vantage dashboard for usage statistics.

### 3. Test Error Handling

```typescript
// Simulate rate limit
const mockError = new Error('Rate limit exceeded');
mockError.statusCode = 429;
```

## Production Considerations

### 1. Backend Proxy

For production, consider proxying API requests through your backend:

```typescript
// pages/api/stock/[symbol].ts
export default async function handler(req, res) {
  const { symbol } = req.query;
  const apiKey = process.env.ALPHA_VANTAGE_API_KEY; // Server-side only
  
  // Make API request with server-side key
  // Return data to client
}
```

Benefits:
- Hide API keys from client
- Rate limiting control
- Request logging
- Cost optimization

### 2. Caching Strategy

```typescript
// Redis cache for production
import Redis from 'ioredis';

const redis = new Redis(process.env.REDIS_URL);

async function getCachedData(key: string) {
  const cached = await redis.get(key);
  return cached ? JSON.parse(cached) : null;
}

async function setCachedData(key: string, data: any, ttl: number) {
  await redis.setex(key, ttl, JSON.stringify(data));
}
```

### 3. Paid API Tiers

For production apps, consider upgrading:

**Alpha Vantage:**
- $49.99/month: 75 requests/minute
- $149.99/month: 300 requests/minute
- $499.99/month: Unlimited

**Finnhub:**
- $59.99/month: 300 calls/minute
- $129.99/month: 600 calls/minute

## Troubleshooting

### API Key Not Working

1. Check `.env.local` exists and has correct key
2. Restart development server after adding key
3. Verify key format (no extra spaces)
4. Check API provider dashboard for key status

### Rate Limit Exceeded

1. Increase cache TTL: `10 * 60 * 1000` (10 minutes)
2. Reduce widget count
3. Increase refresh intervals
4. Use mock data for development
5. Upgrade to paid tier

### CORS Errors

If you get CORS errors:

1. Use backend proxy (recommended)
2. Check API provider CORS policy
3. Add API key to request headers

### Invalid Response

1. Check API documentation for response format
2. Verify data transformation in service
3. Add error logging for debugging
4. Test with Postman/curl first

## Resources

- **Alpha Vantage Docs**: https://www.alphavantage.co/documentation/
- **Finnhub Docs**: https://finnhub.io/docs/api
- **Yahoo Finance API**: https://rapidapi.com/apidojo/api/yahoo-finance1

---

**Note**: Always keep your API keys secure and never commit them to version control!
