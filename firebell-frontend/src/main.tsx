import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { Providers } from '@/app/providers';
import { queryClient } from '@/app/queryClient';
import { router } from '@/app/router';
import { installSession } from '@/app/session';
import '@/styles/globals.css';

async function start() {
  // Vite inlines the flag, so production builds drop this import and everything behind it.
  if (import.meta.env.VITE_API_MOCKS === 'true') {
    const { startMocks } = await import('@/mocks/browser');
    await startMocks();
  }
  installSession(queryClient, router);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers client={queryClient}>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  );
}

void start();
