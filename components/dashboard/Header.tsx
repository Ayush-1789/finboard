'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { useThemeStore } from '@/lib/store/themeStore';
import { Button } from '../ui/Button';
import { useDataSourceStore } from '@/lib/store/dataSourceStore';
import { WebSocketStatus } from '../ui/WebSocketStatus';

export const Header = () => {
  const { theme, toggleTheme, loadTheme } = useThemeStore();
  const { source, setSource, loadSource } = useDataSourceStore();

  useEffect(() => {
    loadTheme();
    loadSource();
  }, [loadTheme, loadSource]);

  return (
    <header className="bg-white/70 dark:bg-slate-950/70 backdrop-blur-xl border-b border-white/20 dark:border-white/10 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-500/30">
              <Image src="/icon.svg" alt="FinBoard" width={24} height={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                FinBoard
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Financial Dashboard</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className="inline-flex items-center rounded-full bg-white/70 dark:bg-slate-900/70 ring-1 ring-black/5 dark:ring-white/10 p-1">
              <button
                onClick={() => setSource('mock')}
                aria-pressed={source === 'mock'}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                  source === 'mock'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Mock
              </button>
              <button
                onClick={() => setSource('alpha')}
                aria-pressed={source === 'alpha'}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                  source === 'alpha'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                API
              </button>
              <button
                onClick={() => setSource('websocket')}
                aria-pressed={source === 'websocket'}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${
                  source === 'websocket'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                WebSocket
              </button>
            </div>

            {source === 'websocket' && <WebSocketStatus />}

            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTheme}
              className="rounded-full p-2 ring-1 ring-slate-200/60 dark:ring-white/10"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                    clipRule="evenodd"
                  />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                </svg>
              )}
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
};
