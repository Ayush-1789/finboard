import { NextResponse } from 'next/server';

const BASE_URL = 'https://stock.indianapi.in';
const API_KEY = process.env.INDIANAPI_STOCK_API_KEY;

export async function GET(request: Request) {
  if (!API_KEY) {
    return NextResponse.json(
      { error: 'Missing INDIANAPI_STOCK_API_KEY server env var' },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  const path = url.searchParams.get('path') || '';

  // Allowlist a minimal set of endpoints we actually use.
  const allowedPaths = new Set(['/stock', '/trending', '/historical_data', '/industry_search']);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!allowedPaths.has(normalizedPath)) {
    return NextResponse.json({ error: `Path not allowed: ${normalizedPath}` }, { status: 400 });
  }

  // Forward all other query params.
  const forwardParams = new URLSearchParams(url.searchParams);
  forwardParams.delete('path');

  const upstreamUrl = `${BASE_URL}${normalizedPath}?${forwardParams.toString()}`;

  // Create AbortController for timeout handling
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        'x-api-key': API_KEY,
        Accept: 'application/json',
      },
      // Avoid caching surprises in dev.
      cache: 'no-store',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const text = await upstream.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }

    // If upstream returns 429, include a clear error message
    if (upstream.status === 429) {
      const responseData = typeof json === 'object' && json !== null ? json : {};
      return NextResponse.json(
        {
          error: 'API rate limit exceeded',
          message: 'Indian API rate limit reached. Please try again later or switch to Mock data.',
          ...responseData,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(json, { status: upstream.status });
  } catch (error) {
    clearTimeout(timeoutId);

    // Handle timeout errors specifically
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Request timeout: upstream API did not respond in time' },
        { status: 504 }
      );
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upstream request failed' },
      { status: 502 }
    );
  }
}
