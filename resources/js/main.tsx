import { RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppUpdateNotice } from './components/AppUpdateNotice';
import { ConfirmProvider } from './components/ConfirmDialog';
import { MutationIndicator } from './components/MutationIndicator';
import { SmallScreenGuard } from './components/SmallScreenGuard';
import './index.css';
import { initNativeValidation } from './lib/nativeValidation';
import { initPwa } from './lib/pwa';
import { queryClient } from './lib/queryClient';
import { router } from './router';

initNativeValidation();
initPwa();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ConfirmProvider>
          <div className="app-viewport-content">
            <RouterProvider router={router} />
            <MutationIndicator />
          </div>
          <AppUpdateNotice />
          <SmallScreenGuard />
        </ConfirmProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
