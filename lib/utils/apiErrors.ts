export const isRateLimitError = (error: unknown): boolean => {
  if (!error) return false;

  const err = error as {
    statusCode?: number;
    message?: string;
    response?: { data?: { error?: string; message?: string } };
  };

  // Check HTTP status code
  if (err.statusCode === 429) return true;

  // Check error message
  const message = (err.message || '').toLowerCase();
  if (
    message.includes('rate limit') ||
    message.includes('api limit') ||
    message.includes('limit exceeded') ||
    message.includes('api_rate_limit') ||
    message.includes('too many requests') ||
    message.includes('quota exceeded')
  ) {
    return true;
  }

  // Check response data for Indian API errors
  const responseError = (
    err.response?.data?.error ||
    err.response?.data?.message ||
    ''
  ).toLowerCase();
  if (
    responseError.includes('rate limit') ||
    responseError.includes('api limit') ||
    responseError.includes('limit exceeded') ||
    responseError.includes('quota') ||
    responseError.includes('too many requests')
  ) {
    return true;
  }

  return false;
};
