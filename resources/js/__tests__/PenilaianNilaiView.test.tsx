import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { UserSession } from '@madrasah/shared';
import { ConfirmProvider } from '../components/ConfirmDialog';
import { PenilaianNilaiView } from '../components/PenilaianNilaiView';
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
        tahunPelajaranAktif: '2026/2027',
        semesterAktif: 'Ganjil',
      },
    }),
    listPublicLembagaKelas: vi.fn().mockResolvedValue({ ok: true, items: ['VII-A', 'VIII-A'] }),
    listPublicLembagaMapel: vi.fn().mockResolvedValue({ ok: true, items: [{ nama: 'Matematika', jjm: 4 }] }),
    listJadwal: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        {
          id: 1,
          guruNama: 'Guru Uji',
          hari: 'Senin',
          jamKe: 'Jam ke-1',
          kelas: 'VIII-A',
          mapel: 'Matematika',
          keterangan: '',
          waliKelas: '',
        },
      ],
    }),
    listNilai: vi.fn().mockResolvedValue({
      ok: true,
      items: [
        {
          id: 11,
          namaGuru: 'Guru Uji',
          tahunPelajaran: '2026/2027',
          semester: 'Ganjil',
          mapel: 'Matematika',
          kelas: 'VIII-A',
          judul: 'Sumatif Bab 1',
          kategori: 'Formatif',
          kkm: 75,
          tanggal: '2026-08-12',
          keterangan: '',
          totalSiswa: 2,
          tuntasCount: 2,
          belumTuntasCount: 0,
          remedialCount: 0,
          pengayaanCount: 1,
          rataRata: 85,
          nilaiTertinggi: 90,
          nilaiTerendah: 80,
          createdAt: '',
          updatedAt: '',
        },
      ],
    }),
    getNilaiDetail: vi.fn().mockResolvedValue({
      ok: true,
      assessment: {
        id: 11,
        namaGuru: 'Guru Uji',
        tahunPelajaran: '2026/2027',
        semester: 'Ganjil',
        mapel: 'Matematika',
        kelas: 'VIII-A',
        judul: 'Sumatif Bab 1',
        kategori: 'Formatif',
        kkm: 75,
        tanggal: '2026-08-12',
        keterangan: '',
      },
      items: [
        {
          siswaId: 1,
          nis: '1001',
          namaSiswa: 'Andi Tuntas',
          jk: 'L',
          nilai: 90,
          remedial: null,
          nilaiAkhir: 90,
          tuntasAwal: true,
          tuntas: true,
          pengayaan: '',
          catatan: '',
        },
      ],
    }),
    rekapNilai: vi.fn().mockResolvedValue({
      ok: true,
      kelas: 'VIII-A',
      assessments: [
        {
          id: 11,
          judul: 'Sumatif Bab 1',
          kategori: 'Formatif',
          mapel: 'Matematika',
          kkm: 75,
          semester: 'Ganjil',
          tahunPelajaran: '2026/2027',
        },
      ],
      students: [
        {
          siswaId: 1,
          nis: '1001',
          namaSiswa: 'Andi Tuntas',
          jk: 'L',
          scores: {
            '11': { nilai: 90, remedial: null, nilaiAkhir: 90, tuntas: true },
          },
          jumlahDinilai: 1,
          jumlahTuntas: 1,
          rataRata: 90,
        },
      ],
    }),
  },
}));

const testUser: UserSession = {
  id: 1,
  username: 'guru.uji',
  nama: 'Guru Uji',
  mapel: 'Matematika',
  role: 'guru',
  jabatan: 'Guru Mata Pelajaran',
};

function renderWithProviders(mode: 'daftar_nilai' | 'analisis_penilaian' | 'remedial_pengayaan') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConfirmProvider>
        <PenilaianNilaiView mode={mode} user={testUser} />
      </ConfirmProvider>
    </QueryClientProvider>,
  );
}

describe('PenilaianNilaiView', () => {
  it('renders student score input and switches cleanly to Leger Nilai Lintas Penilaian', async () => {
    renderWithProviders('daftar_nilai');

    expect(await screen.findByText(/Input Nilai — Sumatif Bab 1/i)).toBeInTheDocument();
    expect(screen.getByText('Andi Tuntas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Leger Nilai Lintas Penilaian/i }));

    await waitFor(() => {
      expect(screen.getByText(/Leger Rekap Nilai — Kelas VIII-A/i)).toBeInTheDocument();
    });
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
  });

  it('mengambil pilihan mapel & kelas dari jadwal mengajar saat membuat penilaian', async () => {
    vi.mocked(api.listJadwal).mockResolvedValueOnce({
      ok: true,
      items: [
        {
          id: 2,
          guruNama: 'Guru Uji',
          hari: 'Selasa',
          jamKe: 'Jam ke-2',
          kelas: 'VII-B',
          mapel: 'PKn',
          keterangan: '',
          waliKelas: '',
        },
      ],
    });

    renderWithProviders('daftar_nilai');

    const tombolBuat = await screen.findByRole('button', { name: /Buat Penilaian/i });
    await waitFor(() => expect(tombolBuat).toBeEnabled());
    fireEvent.click(tombolBuat);

    const mapelSelect = screen.getByLabelText('Mata Pelajaran') as HTMLSelectElement;
    await waitFor(() => expect(mapelSelect).toHaveValue('PKn'));
    expect(Array.from(mapelSelect.options).map((option) => option.textContent)).toEqual(['PKn']);

    const kelasSelect = screen.getByLabelText('Kelas') as HTMLSelectElement;
    expect(kelasSelect).toHaveValue('VII-B');
    expect(Array.from(kelasSelect.options).map((option) => option.textContent)).toEqual(['VII-B']);
  });
});
