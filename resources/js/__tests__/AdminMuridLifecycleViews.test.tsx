import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MuridNaikKelasView } from '../components/AdminMuridLifecycleViews';
import { ConfirmProvider } from '../components/ConfirmDialog';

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
        tahunPelajaranAktif: '2026/2027',
        semesterAktif: 'Ganjil',
      },
    }),
    listLembagaKelas: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        {
          id: 1,
          tingkat: 'VII',
          nama: 'VII-A',
          namaAlias: '',
          waliKelas: '',
          jurusan: 'UMUM',
          jenis: 'Paket',
          kurikulum: 'Kurmer',
          jenisNamaKelas: 'Huruf',
          kapasitas: 32,
          jumlahSiswa: 2,
        },
        {
          id: 2,
          tingkat: 'VIII',
          nama: 'VIII-A',
          namaAlias: '',
          waliKelas: '',
          jurusan: 'UMUM',
          jenis: 'Paket',
          kurikulum: 'Kurmer',
          jenisNamaKelas: 'Huruf',
          kapasitas: 32,
          jumlahSiswa: 0,
        },
      ],
    }),
    listSiswa: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        {
          id: 101,
          kelas: 'VII-A',
          nis: '2001',
          nisn: '002001',
          nama: 'Ahmad Aktif',
          jk: 'L',
          tempatLahir: 'Mataram',
          tanggalLahir: '2014-01-01',
          status: 'Aktif',
          fotoUrl: '',
        },
        {
          id: 102,
          kelas: 'VII-A',
          nis: '2002',
          nisn: '002002',
          nama: 'Siti Aktif',
          jk: 'P',
          tempatLahir: 'Mataram',
          tanggalLahir: '2014-02-02',
          status: 'Aktif',
          fotoUrl: '',
        },
      ],
    }),
  },
}));

describe('MuridNaikKelasView', () => {
  it('supports native selection checkboxes and indeterminate master state', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ConfirmProvider>
          <MuridNaikKelasView />
        </ConfirmProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Ahmad Aktif')).toBeInTheDocument();
    const master = screen.getByLabelText('Pilih semua siswa di daftar') as HTMLInputElement;
    const first = screen.getByLabelText('Pilih Ahmad Aktif') as HTMLInputElement;

    expect(master.checked).toBe(false);
    expect(master.indeterminate).toBe(false);

    fireEvent.click(first);
    await waitFor(() => {
      expect(master.indeterminate).toBe(true);
    });

    fireEvent.click(master);
    await waitFor(() => {
      expect(master.checked).toBe(true);
      expect(master.indeterminate).toBe(false);
    });
  });
});
