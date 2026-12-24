<?php

namespace App\Http\Controllers;

use App\Support\Api;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NilaiController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $pg = Api::pagination($request);

        $periode = PeriodeAktif::current();
        $kelas = trim((string) $request->query('kelas', ''));
        $mapel = trim((string) $request->query('mapel', ''));
        $reqSemester = trim((string) $request->query('semester', ''));
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $semester = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];
        $tahunPelajaran = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $kategori = trim((string) $request->query('kategori', ''));

        $baseQuery = DB::table('penilaian_nilai')
            ->where('user_id', $user->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester);

        if ($kelas !== '') {
            $baseQuery->where('kelas', $kelas);
        }
        if ($mapel !== '') {
            $baseQuery->where('mapel', $mapel);
        }
        if ($kategori !== '') {
            $baseQuery->where('kategori', $kategori);
        }

        $total = (clone $baseQuery)->count();
        $rows = $baseQuery
            ->orderBy('kelas')
            ->orderBy('tanggal')
            ->orderBy('id')
            ->offset($pg['offset'])
            ->limit($pg['perPage'])
            ->get();

        $ids = $rows->pluck('id')->all();
        $statsByPenilaian = [];
        if ($ids !== []) {
            $itemRows = DB::table('penilaian_nilai_item')
                ->whereIn('penilaian_id', $ids)
                ->get();

            foreach ($itemRows as $item) {
                $pid = (int) $item->penilaian_id;
                $statsByPenilaian[$pid][] = $item;
            }
        }

        $items = $rows->map(function ($row) use ($statsByPenilaian) {
            $pid = (int) $row->id;
            $kkm = (int) $row->kkm;
            $entries = $statsByPenilaian[$pid] ?? [];

            $count = count($entries);
            $sum = 0;
            $tuntasCount = 0;
            $belumTuntasCount = 0;
            $remedialCount = 0;
            $pengayaanCount = 0;
            $maxScore = null;
            $minScore = null;

            foreach ($entries as $entry) {
                $nilaiAwal = (int) $entry->nilai;
                $remedial = $entry->remedial !== null ? (int) $entry->remedial : null;
                $nilaiAkhir = $remedial !== null ? max($nilaiAwal, $remedial) : $nilaiAwal;

                $sum += $nilaiAkhir;
                if ($nilaiAkhir >= $kkm) {
                    $tuntasCount++;
                } else {
                    $belumTuntasCount++;
                }
                if ($nilaiAwal < $kkm || $remedial !== null) {
                    $remedialCount++;
                }
                if (trim((string) ($entry->pengayaan ?? '')) !== '') {
                    $pengayaanCount++;
                }
                $maxScore = $maxScore === null ? $nilaiAkhir : max($maxScore, $nilaiAkhir);
                $minScore = $minScore === null ? $nilaiAkhir : min($minScore, $nilaiAkhir);
            }

            return [
                'id' => $pid,
                'namaGuru' => (string) $row->nama_guru,
                'tahunPelajaran' => (string) $row->tahun_pelajaran,
                'semester' => (string) $row->semester,
                'mapel' => (string) $row->mapel,
                'kelas' => (string) $row->kelas,
                'judul' => (string) $row->judul,
                'kategori' => (string) $row->kategori,
                'kkm' => $kkm,
                'tanggal' => (string) ($row->tanggal ?? ''),
                'keterangan' => (string) ($row->keterangan ?? ''),
                'totalSiswa' => $count,
                'tuntasCount' => $tuntasCount,
                'belumTuntasCount' => $belumTuntasCount,
                'remedialCount' => $remedialCount,
                'pengayaanCount' => $pengayaanCount,
                'rataRata' => $count > 0 ? round($sum / $count, 1) : 0,
                'nilaiTertinggi' => $maxScore ?? 0,
                'nilaiTerendah' => $minScore ?? 0,
                'createdAt' => (string) ($row->created_at ?? ''),
                'updatedAt' => (string) ($row->updated_at ?? ''),
            ];
        })->all();

        return response()->json([
            'ok' => true,
            'items' => $items,
            'total' => $total,
            'page' => $pg['page'],
            'perPage' => $pg['perPage'],
        ]);
    }

    public function rekap(Request $request): JsonResponse
    {
        $user = $request->user();
        $periode = PeriodeAktif::current();
        $kelas = trim((string) $request->query('kelas', ''));
        $reqSemester = trim((string) $request->query('semester', ''));
        $reqTahun = trim((string) $request->query('tahunPelajaran', ''));
        $semester = $reqSemester !== '' ? PeriodeAktif::normalizeSemester($reqSemester) : $periode['semester'];
        $tahunPelajaran = $reqTahun !== '' ? $reqTahun : $periode['tahun'];
        $mapel = trim((string) $request->query('mapel', ''));

        $query = DB::table('penilaian_nilai')
            ->where('user_id', $user->id)
            ->where('tahun_pelajaran', $tahunPelajaran)
            ->where('semester', $semester);
        if ($kelas !== '') {
            $query->where('kelas', $kelas);
        }
        if ($mapel !== '') {
            $query->where('mapel', $mapel);
        }

        $assessmentRows = $query->orderBy('kelas')->orderBy('tanggal')->orderBy('id')->get();
        $effectiveKelas = $kelas !== '' ? $kelas : (string) ($assessmentRows->first()->kelas ?? '');

        if ($assessmentRows->isEmpty() && $effectiveKelas === '') {
            return response()->json([
                'ok' => true,
                'kelas' => '',
                'assessments' => [],
                'students' => [],
            ]);
        }

        if ($kelas === '' && $effectiveKelas !== '') {
            $assessmentRows = $assessmentRows->where('kelas', $effectiveKelas)->values();
        }

        $ids = $assessmentRows->pluck('id')->map(fn ($v) => (int) $v)->all();
        $itemRows = $ids !== []
            ? DB::table('penilaian_nilai_item')->whereIn('penilaian_id', $ids)->get()
            : collect();

        $byPenilaianStudent = [];
        $byPenilaianKey = [];
        foreach ($itemRows as $entry) {
            $pid = (int) $entry->penilaian_id;
            if ($entry->siswa_id !== null) {
                $byPenilaianStudent[$pid][(int) $entry->siswa_id] = $entry;
            }
            $byPenilaianKey[$pid][((string) $entry->nis).'|'.((string) $entry->nama_siswa)] = $entry;
        }

        $activeStudents = $effectiveKelas !== ''
            ? DB::table('siswa')
                ->select(['id', 'nis', 'nama', 'jk'])
                ->where('kelas', $effectiveKelas)
                ->where('status', 'Aktif')
                ->where('tahun_pelajaran', $tahunPelajaran !== '' ? $tahunPelajaran : PeriodeAktif::tahun())
                ->orderBy('nama')
                ->get()
            : collect();

        $studentPayload = [];
        $seenKeys = [];

        $buildStudentScores = function (?int $sid, string $nis, string $nama, string $jk) use (
            $assessmentRows,
            $byPenilaianStudent,
            $byPenilaianKey,
        ): array {
            $key = $nis.'|'.$nama;
            $scores = [];
            $sum = 0;
            $count = 0;
            $tuntasCount = 0;

            foreach ($assessmentRows as $ass) {
                $pid = (int) $ass->id;
                $kkm = (int) $ass->kkm;
                $matched = ($sid !== null ? ($byPenilaianStudent[$pid][$sid] ?? null) : null)
                    ?? ($byPenilaianKey[$pid][$key] ?? null);

                if ($matched) {
                    $nilai = (int) $matched->nilai;
                    $remedial = $matched->remedial !== null ? (int) $matched->remedial : null;
                    $akhir = $remedial !== null ? max($nilai, $remedial) : $nilai;
                    $isTuntas = $akhir >= $kkm;
                    $sum += $akhir;
                    $count++;
                    if ($isTuntas) {
                        $tuntasCount++;
                    }
                    $scores[(string) $pid] = [
                        'nilai' => $nilai,
                        'remedial' => $remedial,
                        'nilaiAkhir' => $akhir,
                        'tuntas' => $isTuntas,
                    ];
                } else {
                    $scores[(string) $pid] = null;
                }
            }

            $avg = $count > 0 ? round($sum / $count, 1) : 0;

            return [
                'siswaId' => $sid,
                'nis' => $nis,
                'namaSiswa' => $nama,
                'jk' => $jk === 'P' ? 'P' : 'L',
                'scores' => $scores,
                'jumlahDinilai' => $count,
                'jumlahTuntas' => $tuntasCount,
                'rataRata' => $avg,
            ];
        };

        foreach ($activeStudents as $student) {
            $sid = (int) $student->id;
            $nis = (string) ($student->nis ?? '-');
            $nama = (string) $student->nama;
            $seenKeys[$nis.'|'.$nama] = true;
            $studentPayload[] = $buildStudentScores($sid, $nis, $nama, (string) $student->jk);
        }

        foreach ($itemRows as $entry) {
            $key = ((string) $entry->nis).'|'.((string) $entry->nama_siswa);
            if (isset($seenKeys[$key])) {
                continue;
            }
            $seenKeys[$key] = true;
            $studentPayload[] = $buildStudentScores(
                $entry->siswa_id !== null ? (int) $entry->siswa_id : null,
                (string) ($entry->nis ?? '-'),
                (string) $entry->nama_siswa,
                'L',
            );
        }

        usort($studentPayload, fn ($a, $b) => strcmp((string) $a['namaSiswa'], (string) $b['namaSiswa']));

        return response()->json([
            'ok' => true,
            'kelas' => $effectiveKelas,
            'assessments' => $assessmentRows->map(fn ($ass) => [
                'id' => (int) $ass->id,
                'judul' => (string) $ass->judul,
                'kategori' => (string) $ass->kategori,
                'mapel' => (string) $ass->mapel,
                'kkm' => (int) $ass->kkm,
                'semester' => (string) $ass->semester,
                'tahunPelajaran' => (string) $ass->tahun_pelajaran,
            ])->values()->all(),
            'students' => $studentPayload,
        ]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $nilaiId = Api::parseId($id);
        if (! $nilaiId) {
            return response()->json(['ok' => false, 'message' => 'ID penilaian tidak valid.'], 400);
        }

        $user = $request->user();
        $row = DB::table('penilaian_nilai')
            ->where('id', $nilaiId)
            ->where('user_id', $user->id)
            ->first();

        if (! $row) {
            return response()->json(['ok' => false, 'message' => 'Data penilaian tidak ditemukan.'], 404);
        }

        $savedRows = DB::table('penilaian_nilai_item')
            ->where('penilaian_id', $nilaiId)
            ->orderBy('nama_siswa')
            ->get();

        $savedBySiswaId = [];
        $savedByKey = [];
        foreach ($savedRows as $saved) {
            if ($saved->siswa_id !== null) {
                $savedBySiswaId[(int) $saved->siswa_id] = $saved;
            }
            $savedByKey[((string) $saved->nis).'|'.((string) $saved->nama_siswa)] = $saved;
        }

        $activeStudents = DB::table('siswa')
            ->select(['id', 'nis', 'nama', 'jk'])
            ->where('kelas', (string) $row->kelas)
            ->where('status', 'Aktif')
            ->where(
                'tahun_pelajaran',
                trim((string) ($row->tahun_pelajaran ?? '')) !== ''
                    ? trim((string) $row->tahun_pelajaran)
                    : PeriodeAktif::tahun(),
            )
            ->orderBy('nama')
            ->get();

        $kkm = (int) $row->kkm;
        $usedSavedIds = [];
        $items = [];

        foreach ($activeStudents as $student) {
            $sid = (int) $student->id;
            $key = ((string) $student->nis).'|'.((string) $student->nama);
            $matched = $savedBySiswaId[$sid] ?? $savedByKey[$key] ?? null;
            if ($matched) {
                $usedSavedIds[(int) $matched->id] = true;
            }

            $nilai = $matched ? (int) $matched->nilai : 0;
            $remedial = $matched && $matched->remedial !== null ? (int) $matched->remedial : null;
            $nilaiAkhir = $remedial !== null ? max($nilai, $remedial) : $nilai;

            $items[] = [
                'siswaId' => $sid,
                'nis' => (string) ($student->nis ?? '-'),
                'namaSiswa' => (string) $student->nama,
                'jk' => $student->jk === 'P' ? 'P' : 'L',
                'nilai' => $nilai,
                'remedial' => $remedial,
                'nilaiAkhir' => $nilaiAkhir,
                'tuntasAwal' => $nilai >= $kkm,
                'tuntas' => $nilaiAkhir >= $kkm,
                'pengayaan' => $matched ? (string) ($matched->pengayaan ?? '') : '',
                'catatan' => $matched ? (string) ($matched->catatan ?? '') : '',
            ];
        }

        foreach ($savedRows as $saved) {
            if (isset($usedSavedIds[(int) $saved->id])) {
                continue;
            }
            $nilai = (int) $saved->nilai;
            $remedial = $saved->remedial !== null ? (int) $saved->remedial : null;
            $nilaiAkhir = $remedial !== null ? max($nilai, $remedial) : $nilai;

            $items[] = [
                'siswaId' => $saved->siswa_id ? (int) $saved->siswa_id : null,
                'nis' => (string) ($saved->nis ?? '-'),
                'namaSiswa' => (string) $saved->nama_siswa,
                'jk' => 'L',
                'nilai' => $nilai,
                'remedial' => $remedial,
                'nilaiAkhir' => $nilaiAkhir,
                'tuntasAwal' => $nilai >= $kkm,
                'tuntas' => $nilaiAkhir >= $kkm,
                'pengayaan' => (string) ($saved->pengayaan ?? ''),
                'catatan' => (string) ($saved->catatan ?? ''),
            ];
        }

        return response()->json([
            'ok' => true,
            'assessment' => [
                'id' => (int) $row->id,
                'namaGuru' => (string) $row->nama_guru,
                'tahunPelajaran' => (string) $row->tahun_pelajaran,
                'semester' => (string) $row->semester,
                'mapel' => (string) $row->mapel,
                'kelas' => (string) $row->kelas,
                'judul' => (string) $row->judul,
                'kategori' => (string) $row->kategori,
                'kkm' => $kkm,
                'tanggal' => (string) ($row->tanggal ?? ''),
                'keterangan' => (string) ($row->keterangan ?? ''),
            ],
            'items' => $items,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $user = $request->user();
        $mapel = trim((string) ($data['mapel'] ?? '')) !== ''
            ? trim((string) $data['mapel'])
            : ($user->mapel ?: '-');

        $id = DB::transaction(function () use ($data, $user, $mapel) {
            $now = now();
            $penilaianId = DB::table('penilaian_nilai')->insertGetId([
                'user_id' => $user->id,
                'nama_guru' => $user->nama,
                'tahun_pelajaran' => trim((string) $data['tahunPelajaran']),
                'semester' => (string) $data['semester'],
                'mapel' => $mapel,
                'kelas' => trim((string) $data['kelas']),
                'judul' => trim((string) $data['judul']),
                'kategori' => trim((string) $data['kategori']),
                'kkm' => (int) $data['kkm'],
                'tanggal' => trim((string) ($data['tanggal'] ?? '')),
                'keterangan' => trim((string) ($data['keterangan'] ?? '')),
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $rows = $this->buildItemRows($penilaianId, $data['items'] ?? [], $now);
            if ($rows !== []) {
                DB::table('penilaian_nilai_item')->insert($rows);
            }

            return $penilaianId;
        });

        return response()->json([
            'ok' => true,
            'id' => $id,
            'message' => 'Daftar nilai berhasil dibuat.',
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $nilaiId = Api::parseId($id);
        if (! $nilaiId) {
            return response()->json(['ok' => false, 'message' => 'ID penilaian tidak valid.'], 400);
        }

        $data = $this->validated($request);
        $user = $request->user();
        $mapel = trim((string) ($data['mapel'] ?? '')) !== ''
            ? trim((string) $data['mapel'])
            : ($user->mapel ?: '-');

        $updated = DB::transaction(function () use ($nilaiId, $data, $user, $mapel) {
            $existing = DB::table('penilaian_nilai')
                ->where('id', $nilaiId)
                ->where('user_id', $user->id)
                ->lockForUpdate()
                ->first();

            if (! $existing) {
                return false;
            }

            $now = now();
            DB::table('penilaian_nilai')->where('id', $nilaiId)->update([
                'nama_guru' => $user->nama,
                'tahun_pelajaran' => trim((string) $data['tahunPelajaran']),
                'semester' => (string) $data['semester'],
                'mapel' => $mapel,
                'kelas' => trim((string) $data['kelas']),
                'judul' => trim((string) $data['judul']),
                'kategori' => trim((string) $data['kategori']),
                'kkm' => (int) $data['kkm'],
                'tanggal' => trim((string) ($data['tanggal'] ?? '')),
                'keterangan' => trim((string) ($data['keterangan'] ?? '')),
                'updated_at' => $now,
            ]);

            if (array_key_exists('items', $data)) {
                DB::table('penilaian_nilai_item')->where('penilaian_id', $nilaiId)->delete();
                $rows = $this->buildItemRows($nilaiId, $data['items'] ?? [], $now);
                if ($rows !== []) {
                    DB::table('penilaian_nilai_item')->insert($rows);
                }
            }

            return true;
        });

        if (! $updated) {
            return response()->json(['ok' => false, 'message' => 'Data penilaian tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Daftar nilai berhasil diperbarui.',
        ]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $nilaiId = Api::parseId($id);
        if (! $nilaiId) {
            return response()->json(['ok' => false, 'message' => 'ID penilaian tidak valid.'], 400);
        }

        $deleted = DB::table('penilaian_nilai')
            ->where('id', $nilaiId)
            ->where('user_id', $request->user()->id)
            ->delete();

        if ($deleted === 0) {
            return response()->json(['ok' => false, 'message' => 'Data penilaian tidak ditemukan.'], 404);
        }

        return response()->json([
            'ok' => true,
            'message' => 'Daftar nilai berhasil dihapus.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        return $request->validate([
            'tahunPelajaran' => ['required', 'string', 'max:30'],
            'semester' => ['required', 'in:Ganjil,Genap'],
            'mapel' => ['nullable', 'string', 'max:120'],
            'kelas' => ['required', 'string', 'max:50'],
            'judul' => ['required', 'string', 'min:2', 'max:200'],
            'kategori' => ['required', 'string', 'max:60'],
            'kkm' => ['required', 'integer', 'min:0', 'max:100'],
            'tanggal' => ['nullable', 'string', 'max:20'],
            'keterangan' => ['nullable', 'string', 'max:2000'],
            'items' => ['nullable', 'array', 'max:200'],
            'items.*.siswaId' => ['nullable', 'integer', 'min:1'],
            'items.*.nis' => ['nullable', 'string', 'max:40'],
            'items.*.namaSiswa' => ['required', 'string', 'max:150'],
            'items.*.nilai' => ['required', 'integer', 'min:0', 'max:100'],
            'items.*.remedial' => ['nullable', 'integer', 'min:0', 'max:100'],
            'items.*.pengayaan' => ['nullable', 'string', 'max:255'],
            'items.*.catatan' => ['nullable', 'string', 'max:255'],
        ], [
            'tahunPelajaran.required' => 'Tahun pelajaran wajib dipilih.',
            'semester.required' => 'Semester wajib dipilih.',
            'kelas.required' => 'Kelas wajib dipilih.',
            'judul.required' => 'Judul penilaian wajib diisi.',
            'judul.min' => 'Judul penilaian minimal 2 karakter.',
            'kategori.required' => 'Kategori penilaian wajib dipilih.',
            'kkm.required' => 'Nilai KKM wajib diisi.',
            'kkm.min' => 'Nilai KKM minimal 0.',
            'kkm.max' => 'Nilai KKM maksimal 100.',
            'items.*.nilai.min' => 'Nilai siswa harus di antara 0 sampai 100.',
            'items.*.nilai.max' => 'Nilai siswa harus di antara 0 sampai 100.',
            'items.*.remedial.min' => 'Nilai remedial harus di antara 0 sampai 100.',
            'items.*.remedial.max' => 'Nilai remedial harus di antara 0 sampai 100.',
        ]);
    }

    /**
     * @param array<int, array<string, mixed>> $items
     * @return array<int, array<string, mixed>>
     */
    private function buildItemRows(int $penilaianId, array $items, mixed $now): array
    {
        $rows = [];
        foreach ($items as $entry) {
            $siswaId = isset($entry['siswaId']) && is_numeric($entry['siswaId']) ? (int) $entry['siswaId'] : null;
            $remedialRaw = $entry['remedial'] ?? null;
            $remedial = ($remedialRaw !== null && $remedialRaw !== '') ? (int) $remedialRaw : null;

            $rows[] = [
                'penilaian_id' => $penilaianId,
                'siswa_id' => $siswaId,
                'nis' => trim((string) ($entry['nis'] ?? '-')) ?: '-',
                'nama_siswa' => trim((string) $entry['namaSiswa']),
                'nilai' => (int) $entry['nilai'],
                'remedial' => $remedial,
                'pengayaan' => mb_substr(trim((string) ($entry['pengayaan'] ?? '')), 0, 255),
                'catatan' => mb_substr(trim((string) ($entry['catatan'] ?? '')), 0, 255),
                'updated_at' => $now,
            ];
        }

        return $rows;
    }
}
