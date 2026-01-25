import React from 'react';
import { Card, CardContent } from './Card';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';

interface ErrorDisplayProps {
  message: string;
  onRetry?: () => void;
  rateLimited?: boolean;
}

export const ErrorDisplay = ({ message, onRetry, rateLimited = false }: ErrorDisplayProps) => {
  const setSource = useDataSourceStore((state) => state.setSource);

  const handleSwitchToMock = () => {
    setSource('mock');
  };

  return (
    <Card className="border-red-200 dark:border-red-900">
      <CardContent>
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="text-red-600 dark:text-red-400 mb-4">
            <svg
              className="w-12 h-12 mx-auto"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
            Error Loading Data
          </h3>
          <p className="text-gray-600 dark:text-gray-400 mb-4">{message}</p>
          <div className="flex gap-2">
            {rateLimited && (
              <button
                onClick={handleSwitchToMock}
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                Switch to Mock Data
              </button>
            )}
            {onRetry && (
              <button
                onClick={onRetry}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Try Again
              </button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
