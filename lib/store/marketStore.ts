'use client';

import { create } from 'zustand';
import { storage } from '@/lib/utils/storage';

export type Market = 'us' | 'in';

interface MarketStore {
  market: Market;
  setMarket: (market: Market) => void;
  loadMarket: () => void;
}

export const useMarketStore = create<MarketStore>((set) => ({
  market: 'in' as Market,

  setMarket: (market) => {
    set({ market });
    storage.set('market', market);
  },

  loadMarket: () => {
    const saved = storage.get<Market>('market');
    if (saved === 'us' || saved === 'in') {
      set({ market: saved });
    }
  },
}));
