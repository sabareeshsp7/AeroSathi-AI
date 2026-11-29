import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

export function PlanningShell({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { gcTime: 300_000 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <div className="planning-page">{children}</div>
    </QueryClientProvider>
  );
}
