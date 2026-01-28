import { NextResponse } from 'next/server';
import { apiKeyRotator } from '@/lib/utils/apiKeyRotator';

const BASE_URL = 'https://stock.indianapi.in';

export async function GET(request: Request) {
  const userApiKey = request.headers.get('x-api-key') || undefined;
  const apiKey = userApiKey || apiKeyRotator.getKey('INDIANAPI_STOCK_API_KEY');

  if (!apiKey) {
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
        'x-api-key': apiKey,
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

    // If upstream returns 429, rotate key and retry
    if (upstream.status === 429) {
      if (userApiKey) {
        const responseData = typeof json === 'object' && json !== null ? json : {};
        return NextResponse.json(
          {
            error: 'API rate limit exceeded for provided API key',
            message: 'Your Indian API key hit a rate limit. Please try again later.',
            ...responseData,
          },
          { status: 429 }
        );
      }
      console.log('[Indian API Proxy] Rate limit hit, rotating key...');
      const nextKey = apiKeyRotator.rotateKey('INDIANAPI_STOCK_API_KEY', 'rate limit');

      if (nextKey && apiKeyRotator.getAvailableKeyCount('INDIANAPI_STOCK_API_KEY') > 0) {
        console.log('[Indian API Proxy] Retrying with next key...');

        // Retry with new key
        const retryController = new AbortController();
        const retryTimeoutId = setTimeout(() => retryController.abort(), 10000);

        try {
          const retryUpstream = await fetch(upstreamUrl, {
            headers: {
              'x-api-key': nextKey,
              Accept: 'application/json',
            },
            cache: 'no-store',
            signal: retryController.signal,
          });

          clearTimeout(retryTimeoutId);

          const retryText = await retryUpstream.text();
          let retryJson: unknown;
          try {
            retryJson = JSON.parse(retryText);
          } catch {
            retryJson = { raw: retryText };
          }

          return NextResponse.json(retryJson, { status: retryUpstream.status });
        } catch {
          clearTimeout(retryTimeoutId);
          // Fall through to original error handling
        }
      }

      const responseData = typeof json === 'object' && json !== null ? json : {};
      return NextResponse.json(
        {
          error: 'API rate limit exceeded',
          message:
            'All Indian API keys rate limited. Please try again later or switch to Mock data.',
          availableKeys: apiKeyRotator.getAvailableKeyCount('INDIANAPI_STOCK_API_KEY'),
          totalKeys: apiKeyRotator.getKeyCount('INDIANAPI_STOCK_API_KEY'),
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
