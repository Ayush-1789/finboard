export const isRateLimitError = (error: unknown): boolean => {
  if (!error) return false;
  const err = error as { statusCode?: number; message?: string };
  if (err.statusCode === 429) return true;
  const message = (err.message || '').toLowerCase();
  return message.includes('rate limit') || 
         message.includes('api limit') || 
         message.includes('limit exceeded') ||
         message.includes('api_rate_limit');
};
