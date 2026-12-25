import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getCurrentRelease } from '../lib/appRelease';
import { LoginPage } from '../routes/LoginPage';

vi.mock('../lib/api', () => ({
  api: {
    me: vi.fn().mockResolvedValue({
      ok: false,
      user: null,
      recaptchaAktif: false,
      recaptchaSiteKey: '',
    }),
    authConfig: vi.fn().mockResolvedValue({
      ok: true,
      recaptchaAktif: false,
      recaptchaSiteKey: '',
    }),
    login: vi.fn(),
  },
}));

describe('LoginPage', () => {
  it('menampilkan keterangan versi web app sejajar dengan footer RASMANTECH', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const activeVersion = getCurrentRelease().version;

    render(
      <QueryClientProvider client={queryClient}>
        <LoginPage onLoggedIn={vi.fn()} />
      </QueryClientProvider>,
    );

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent('© RASMANTECH 2026');
    expect(footer).toHaveTextContent(`Versi ${activeVersion}`);
    expect(footer).not.toHaveTextContent('•');
  });
});
