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
  const allowedPaths = new Set([
    '/stock',
    '/trending',
    '/historical_data',
    '/industry_search',
  ]);

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!allowedPaths.has(normalizedPath)) {
    return NextResponse.json(
      { error: `Path not allowed: ${normalizedPath}` },
      { status: 400 }
    );
  }

  // Forward all other query params.
  const forwardParams = new URLSearchParams(url.searchParams);
  forwardParams.delete('path');

  const upstreamUrl = `${BASE_URL}${normalizedPath}?${forwardParams.toString()}`;

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        'x-api-key': API_KEY,
        Accept: 'application/json',
      },
      // Avoid caching surprises in dev.
      cache: 'no-store',
    });

    const text = await upstream.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }

    return NextResponse.json(json, { status: upstream.status });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Upstream request failed' },
      { status: 502 }
    );
  }
}
