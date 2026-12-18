import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { UserSession } from '@madrasah/shared';
import { ConfirmProvider } from '../components/ConfirmDialog';
import { KktpView } from '../components/PerangkatModules';
import { ProgramView } from '../components/ProgramModules';
import { api } from '../lib/api';

vi.mock('../lib/api', () => ({
  api: {
    getPublicLembagaProfil: vi.fn().mockResolvedValue({
      ok: true,
      profil: {
        namaMadrasah: 'MTs Uji',
        nsm: '',
        npsn: '',
        alamat: '',
        telepon: '',
        email: '',
        kepalaMadrasah: '',
        nipKepala: '',
        tahunPelajaranAktif: '2025/2026',
        semesterAktif: 'Ganjil',
      },
    }),
    getGuruProfil: vi.fn().mockResolvedValue({
      ok: true,
      profil: { nip: '', nuptkNik: '' },
    }),
    listPublicLembagaKelas: vi.fn().mockResolvedValue({ ok: true, items: ['VII-A', 'VIII-A'] }),
    listPublicLembagaMapel: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        { nama: "Al-Qur'an Hadis", jjm: 2 },
        { nama: 'Matematika', jjm: 4 },
        { nama: 'PKn', jjm: 3 },
      ],
    }),
    listJadwal: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        {
          id: 1,
          guruNama: 'Guru Uji',
          hari: 'Senin',
          jamKe: 'Jam ke-1',
          kelas: 'VII-B',
          mapel: 'PKn',
          keterangan: '',
          waliKelas: '',
        },
        {
          id: 2,
          guruNama: 'Guru Uji',
          hari: 'Selasa',
          jamKe: 'Jam ke-2',
          kelas: 'VIII-A',
          mapel: 'Matematika',
          keterangan: '',
          waliKelas: '',
        },
      ],
    }),
    getPerangkat: vi.fn().mockResolvedValue({ ok: true, items: [] }),
    getProgram: vi.fn().mockResolvedValue({
      ok: true,
      program: {
        id: null,
        jenis: 'prota',
        tahunPelajaran: '2025/2026',
        semester: '',
        mapel: '',
        kelas: '',
      },
      items: [],
    }),
  },
}));

const guruTanpaMapel: UserSession = {
  id: 99,
  username: 'guru.uji',
  nama: 'Guru Uji',
  mapel: '-',
  role: 'guru',
  jabatan: 'Guru Mata Pelajaran',
};

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </QueryClientProvider>,
  );
}

function optionTexts(select: HTMLSelectElement): (string | null)[] {
  return Array.from(select.options).map((option) => option.textContent);
}

describe('Opsi mapel perangkat pembelajaran dari jadwal mengajar', () => {
  it('KKTP memakai mapel & kelas jadwal, bukan daftar mapel statis', async () => {
    renderWithProviders(<KktpView user={guruTanpaMapel} />);

    const mapelSelect = screen.getByLabelText('Mata Pelajaran') as HTMLSelectElement;
    await waitFor(() => expect(mapelSelect).toHaveValue('PKn'));

    expect(optionTexts(mapelSelect)).toEqual(['PKn', 'Matematika']);
    expect(optionTexts(mapelSelect)).not.toContain("Al-Qur'an Hadis");

    const kelasSelect = screen.getByLabelText('Kelas') as HTMLSelectElement;
    expect(kelasSelect).toHaveValue('VII-B');
    expect(optionTexts(kelasSelect)).toEqual(['VII-B']);

    fireEvent.change(mapelSelect, { target: { value: 'Matematika' } });

    await waitFor(() => expect(kelasSelect).toHaveValue('VIII-A'));
    expect(optionTexts(kelasSelect)).toEqual(['VIII-A']);
  });

  it('Prota memakai mapel & kelas jadwal serta menghormati mapel guru yang cocok', async () => {
    renderWithProviders(<ProgramView jenis="prota" user={{ ...guruTanpaMapel, mapel: 'Matematika' }} />);

    const mapelSelect = screen.getByLabelText('Mata Pelajaran') as HTMLSelectElement;
    await waitFor(() => expect(mapelSelect).toHaveValue('Matematika'));
    expect(optionTexts(mapelSelect)).toEqual(['PKn', 'Matematika']);

    const kelasSelect = screen.getByLabelText('Kelas') as HTMLSelectElement;
    await waitFor(() => expect(kelasSelect).toHaveValue('VIII-A'));
    expect(optionTexts(kelasSelect)).toEqual(['VIII-A']);
  });

  it('menampilkan panduan saat guru belum punya jadwal mengajar', async () => {
    vi.mocked(api.listJadwal).mockResolvedValueOnce({ ok: true, items: [] });

    renderWithProviders(<KktpView user={guruTanpaMapel} />);

    await waitFor(() =>
      expect(screen.getByLabelText('Mata Pelajaran')).toHaveTextContent('Belum ada jadwal mengajar'),
    );
    expect(screen.getByLabelText('Kelas')).toHaveTextContent('Belum ada kelas di jadwal');
    expect(
      screen.getByText(/Minta admin\s+mengatur jadwal terlebih dahulu/i),
    ).toBeInTheDocument();
    expect(api.getPerangkat).not.toHaveBeenCalled();
  });
});
