'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

/** TanStack Query wrapper for the BlockCircle API. */
export function useApi<T = unknown>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => api<T>(path),
    enabled,
  });
}

export function useApiMutation<T = unknown, Body = unknown>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: Body) => api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) }),
    onSuccess: (_d, _v, ctx?: { invalidate?: string[] }) => {
      if (ctx?.invalidate) qc.invalidateQueries({ queryKey: ctx.invalidate });
    },
  });
}