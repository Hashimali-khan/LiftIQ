import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 'always' (here and below): when offline, fail and say so instead of waiting silently.
      networkMode: 'always',
      refetchOnReconnect: true,
      staleTime: 30_000,
      // 4xx answers will not change on retry.
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
    mutations: { retry: false, networkMode: 'always' },
  },
});
