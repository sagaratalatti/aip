'use client';

import { create } from 'zustand';

interface SearchState {
  query: string;
  setQuery: (q: string) => void;
  selectedFingerprint: string | null;
  setSelectedFingerprint: (fp: string | null) => void;
  graphDepth: number;
  setGraphDepth: (d: number) => void;
}

export const useAgentStore = create<SearchState>((set) => ({
  query: '',
  setQuery: (query) => set({ query }),
  selectedFingerprint: null,
  setSelectedFingerprint: (selectedFingerprint) => set({ selectedFingerprint }),
  graphDepth: 1,
  setGraphDepth: (graphDepth) => set({ graphDepth }),
}));
