import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { config as configureZod } from 'zod/v4/core';
import App from './App.tsx';
import { queryClient } from './lib/queryClient';
import './index.css';

// The security policy in vercel.json forbids eval, which zod would otherwise try to use.
configureZod({ jitless: true });

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>
);

// Lets the app be installed and open without a connection. It never stores user data: see public/sw.js.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((error: unknown) => console.warn('Offline start is not available.', error));
}
