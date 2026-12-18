import { RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfirmProvider } from './components/ConfirmDialog';
import { MutationIndicator } from './components/MutationIndicator';
import './index.css';
import { initNativeValidation } from './lib/nativeValidation';
import { queryClient } from './lib/queryClient';
import { router } from './router';

initNativeValidation();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ConfirmProvider>
          <RouterProvider router={router} />
          <MutationIndicator />
        </ConfirmProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
