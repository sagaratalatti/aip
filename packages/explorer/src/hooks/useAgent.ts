'use client';

import { useQuery } from '@tanstack/react-query';
import { getAgent, getReputation, getActivity, getGraphConnections, getTrustPath } from '@/lib/api';

export function useAgent(fingerprint: string) {
  return useQuery({
    queryKey: ['agent', fingerprint],
    queryFn: () => getAgent(fingerprint),
    enabled: !!fingerprint,
  });
}

export function useReputation(fingerprint: string) {
  return useQuery({
    queryKey: ['reputation', fingerprint],
    queryFn: () => getReputation(fingerprint),
    enabled: !!fingerprint,
    staleTime: 30_000,
  });
}

export function useActivity(fingerprint: string, offset = 0, limit = 20) {
  return useQuery({
    queryKey: ['activity', fingerprint, offset, limit],
    queryFn: () => getActivity(fingerprint, offset, limit),
    enabled: !!fingerprint,
  });
}

export function useGraphConnections(fingerprint: string, depth = 1) {
  return useQuery({
    queryKey: ['graph', fingerprint, depth],
    queryFn: () => getGraphConnections(fingerprint, depth),
    enabled: !!fingerprint,
    staleTime: 120_000,
  });
}

export function useTrustPath(from: string, to: string) {
  return useQuery({
    queryKey: ['trustPath', from, to],
    queryFn: () => getTrustPath(from, to),
    enabled: !!from && !!to,
  });
}
