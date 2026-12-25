import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppUpdateNotice } from '../components/AppUpdateNotice';
import {
  SEEN_VERSION_STORAGE_KEY,
  SW_UPDATE_EVENT,
  getCurrentRelease,
} from '../lib/appRelease';

describe('AppUpdateNotice', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('menampilkan popup fitur baru di tengah halaman saat versi belum pernah dilihat dan menyimpan status setelah ditutup', async () => {
    const activeVersion = getCurrentRelease().version;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            version: activeVersion,
            releasedAt: '25 Desember 2026',
            title: 'Pembaruan Tersedia',
            highlights: ['Fitur reCAPTCHA v2 di halaman login.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    render(<AppUpdateNotice />);

    expect(await screen.findByText('Pembaruan Tersedia')).toBeInTheDocument();
    expect(screen.getByText(`Versi ${activeVersion}`)).toBeInTheDocument();
    expect(screen.getByText('Fitur reCAPTCHA v2 di halaman login.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mengerti' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nanti' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Tutup notifikasi pembaruan' }),
    ).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Perbarui' }));

    expect(window.localStorage.getItem(SEEN_VERSION_STORAGE_KEY)).toBe(activeVersion);
    await waitFor(() => {
      expect(screen.queryByText('Pembaruan Tersedia')).not.toBeInTheDocument();
    });

    // Simulasikan event focus dan SW update setelah klik Perbarui: notif tidak boleh muncul lagi.
    window.dispatchEvent(new Event(SW_UPDATE_EVENT));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.queryByText('Pembaruan Tersedia')).not.toBeInTheDocument();
  });

  it('tidak menampilkan popup bila versi terbaru sudah ditandai telah dilihat', async () => {
    const activeVersion = getCurrentRelease().version;
    window.localStorage.setItem(SEEN_VERSION_STORAGE_KEY, activeVersion);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            version: activeVersion,
            releasedAt: '25 Desember 2026',
            title: 'Pembaruan Tersedia',
            highlights: ['Fitur reCAPTCHA v2 di halaman login.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    render(<AppUpdateNotice />);

    await waitFor(() => {
      expect(fetch).toHaveBeenCalled();
    });
    expect(screen.queryByText('Pembaruan Tersedia')).not.toBeInTheDocument();
  });

  it('menawarkan muat ulang saat server memiliki versi yang lebih baru dari bundle aktif', async () => {
    const activeVersion = getCurrentRelease().version;
    window.localStorage.setItem(SEEN_VERSION_STORAGE_KEY, activeVersion);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            version: '2026.12.26-1',
            releasedAt: '26 Desember 2026',
            title: 'Pembaruan Terbaru',
            highlights: ['Dukungan ekspor baru.'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    render(<AppUpdateNotice />);

    expect(await screen.findByText('Pembaruan Tersedia')).toBeInTheDocument();
    expect(screen.getByText('Versi 2026.12.26-1')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Perbarui' })).toBeInTheDocument();
    expect(screen.getByText('Dukungan ekspor baru.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nanti' })).not.toBeInTheDocument();

    const dialog = document.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute('closedby', 'none');

    // Simulasi klik di luar area popup dan tombol cancel/Esc: modal tetap bertahan.
    if (dialog) {
      fireEvent.pointerDown(dialog, { clientX: 0, clientY: 0 });
      fireEvent.pointerUp(dialog, { clientX: 0, clientY: 0 });
      const cancelEvent = new Event('cancel', { cancelable: true });
      dialog.dispatchEvent(cancelEvent);
      expect(cancelEvent.defaultPrevented).toBe(true);
    }

    expect(screen.getByText('Pembaruan Tersedia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Perbarui' })).toBeInTheDocument();
  });
});
