<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Api;
use App\Support\RichText;
use App\Support\PeriodeAktif;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class WaliKelasController extends Controller
{
    /**
     * Daftar kelas yang dibina (wali kelas) oleh pengguna yang sedang login.
     */
    public function kelas(Request $request): JsonResponse
    {
        $items = $this->kelasBinaan($request->user())
            ->map(function ($row) {
                $nama = (string) $row->nama;

                return [
                    'id' => (int) $row->id,
                    'tingkat' => in_array($row->tingkat, ['VII', 'VIII', 'IX'], true) ? (string) $row->tingkat : 'VII',
                    'nama' => $nama,
                    'namaAlias' => (string) ($row->nama_alias ?? ''),
                    'waliKelas' => (string) ($row->wali_kelas ?? ''),
                    'jumlahSiswa' => DB::table('siswa')
                        ->where('kelas', $nama)
                        ->where('status', 'Aktif')
                        ->where('tahun_pelajaran', PeriodeAktif::tahun())
                        ->count(),
                ];
            })
            ->values()
            ->all();

        return response()->json(['ok' => true, 'items' => $items]);
    }

    /**
     * Rekap kelas binaan: siswa, presensi lintas mapel, nilai lintas guru,
     * status remedial/pengayaan, serta catatan bimbingan wali kelas.
     */
    public function rekap(Request $request): JsonResponse
    {
        $user = $request->user();
        $kelasBinaan = $this->kelasBinaan($user);
        $kelasInfo = $this->resolveKelas(trim((string) $request->query('kelas', '')), $kelasBinaan);
        if ($kelasInfo instanceof JsonResponse) {
            return $kelasInfo;
        }

        $kelas = (string) $kelasInfo->nama;
        $semester = trim((string) $request->query('semester', ''));
        $tahun = trim((string) $request->query('tahunPelajaran', ''));

        $students = DB::table('siswa')
            ->select(['id', 'nis', 'nisn', 'nama', 'jk', 'status'])
            ->where('kelas', $kelas)
            ->where('status', 'Aktif')
            ->where('tahun_pelajaran', $tahun !== '' ? $tahun : PeriodeAktif::tahun())
            ->orderBy('nama')
            ->get();

        $studentByKey = [];
        $studentById = [];
        foreach ($students as $student) {
            $studentByKey[(string) $student->nis.'|'.(string) $student->nama] = $student;
            $studentById[(int) $student->id] = $student;
        }

        // --- Presensi lintas guru di kelas ini ---
        $detailRows = DB::table('detail_presensi_siswa')
            ->select(['nis', 'nama_siswa', 'status'])
            ->where('kelas', $kelas)
            ->get();

        $attendanceByKey = [];
        $attendanceTotals = ['H' => 0, 'S' => 0, 'I' => 0, 'A' => 0];
        foreach ($detailRows as $detail) {
            $key = (string) $detail->nis.'|'.(string) $detail->nama_siswa;
            $status = in_array($detail->status, ['H', 'S', 'I', 'A'], true) ? (string) $detail->status : 'H';
            $attendanceByKey[$key] ??= ['H' => 0, 'S' => 0, 'I' => 0, 'A' => 0];
            $attendanceByKey[$key][$status]++;
            $attendanceTotals[$status]++;
        }

        $meetings = DB::table('presensi_siswa')
            ->select(['id', 'tanggal', 'mapel', 'nama_guru', 'jam_ke', 'total', 'hadir', 'sakit', 'izin', 'alpa', 'keterangan'])
            ->where('kelas', $kelas)
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'tanggal' => (string) $row->tanggal,
                'mapel' => (string) $row->mapel,
                'namaGuru' => (string) $row->nama_guru,
                'jamKe' => (string) $row->jam_ke,
                'total' => (int) $row->total,
                'hadir' => (int) $row->hadir,
                'sakit' => (int) $row->sakit,
                'izin' => (int) $row->izin,
                'alpa' => (int) $row->alpa,
                'keterangan' => (string) ($row->keterangan ?? ''),
            ])
            ->all();

        // --- Nilai lintas mata pelajaran & guru ---
        $nilaiQuery = DB::table('penilaian_nilai')
            ->select([
                'id', 'nama_guru', 'tahun_pelajaran', 'semester', 'mapel', 'kelas',
                'judul', 'kategori', 'kkm', 'tanggal', 'keterangan', 'created_at',
            ])
            ->where('kelas', $kelas);
        if ($semester !== '') {
            $nilaiQuery->where('semester', $semester);
        }
        if ($tahun !== '') {
            $nilaiQuery->where('tahun_pelajaran', $tahun);
        }
        $assessmentRows = $nilaiQuery->orderBy('mapel')->orderBy('tanggal')->orderBy('id')->get();

        $assessmentIds = $assessmentRows->pluck('id')->map(fn ($v) => (int) $v)->all();
        $itemRows = $assessmentIds !== []
            ? DB::table('penilaian_nilai_item')
                ->whereIn('penilaian_id', $assessmentIds)
                ->orderBy('nama_siswa')
                ->orderBy('id')
                ->get()
            : collect();

        $itemsByAssessment = [];
        foreach ($itemRows as $item) {
            $itemsByAssessment[(int) $item->penilaian_id][] = $item;
        }

        $studentScores = [];
        foreach ($students as $student) {
            $studentScores[(int) $student->id] = [
                'siswaId' => (int) $student->id,
                'nilai' => [
                    'jumlahPenilaian' => 0,
                    'jumlahDinilai' => 0,
                    'jumlahTuntas' => 0,
                    'jumlahBelumTuntas' => 0,
                    'jumlahRemedial' => 0,
                    'jumlahPengayaan' => 0,
                ],
                'sum' => 0,
            ];
        }

        $assessments = [];
        $mapelGroups = [];

        foreach ($assessmentRows as $assessment) {
            $pid = (int) $assessment->id;
            $kkm = (int) $assessment->kkm;
            $entries = $itemsByAssessment[$pid] ?? [];

            $sum = 0;
            $count = 0;
            $tuntasCount = 0;
            $belumTuntasCount = 0;
            $remedialCount = 0;
            $pengayaanCount = 0;
            $maxScore = null;
            $minScore = null;
            $payloadItems = [];

            $mapel = (string) $assessment->mapel;
            $mapelGroups[$mapel] ??= [
                'mapel' => $mapel,
                'guru' => [],
                'jumlahPenilaian' => 0,
                'jumlahDinilai' => 0,
                'tuntasCount' => 0,
                'belumTuntasCount' => 0,
                'remedialCount' => 0,
                'pengayaanCount' => 0,
                'sum' => 0,
            ];

            foreach ($entries as $entry) {
                $nilai = (int) $entry->nilai;
                $remedial = $entry->remedial !== null ? (int) $entry->remedial : null;
                $akhir = $remedial !== null ? max($nilai, $remedial) : $nilai;
                $tuntas = $akhir >= $kkm;
                $pengayaan = trim((string) ($entry->pengayaan ?? ''));
                $hasRemedial = $nilai < $kkm || $remedial !== null;
                $hasPengayaan = $pengayaan !== '';

                $sum += $akhir;
                $count++;
                if ($tuntas) {
                    $tuntasCount++;
                } else {
                    $belumTuntasCount++;
                }
                if ($hasRemedial) {
                    $remedialCount++;
                }
                if ($hasPengayaan) {
                    $pengayaanCount++;
                }
                $maxScore = $maxScore === null ? $akhir : max($maxScore, $akhir);
                $minScore = $minScore === null ? $akhir : min($minScore, $akhir);

                $payloadItems[] = [
                    'siswaId' => $entry->siswa_id !== null ? (int) $entry->siswa_id : null,
                    'nis' => (string) ($entry->nis ?? '-'),
                    'namaSiswa' => (string) $entry->nama_siswa,
                    'nilai' => $nilai,
                    'remedial' => $remedial,
                    'nilaiAkhir' => $akhir,
                    'tuntasAwal' => $nilai >= $kkm,
                    'tuntas' => $tuntas,
                    'pengayaan' => $pengayaan,
                    'catatan' => (string) ($entry->catatan ?? ''),
                ];

                $student = ($entry->siswa_id !== null ? ($studentById[(int) $entry->siswa_id] ?? null) : null)
                    ?? ($studentByKey[((string) $entry->nis).'|'.((string) $entry->nama_siswa)] ?? null);
                if ($student) {
                    $sid = (int) $student->id;
                    $studentScores[$sid]['nilai']['jumlahDinilai']++;
                    $studentScores[$sid]['sum'] += $akhir;
                    if ($tuntas) {
                        $studentScores[$sid]['nilai']['jumlahTuntas']++;
                    } else {
                        $studentScores[$sid]['nilai']['jumlahBelumTuntas']++;
                    }
                    if ($hasRemedial) {
                        $studentScores[$sid]['nilai']['jumlahRemedial']++;
                    }
                    if ($hasPengayaan) {
                        $studentScores[$sid]['nilai']['jumlahPengayaan']++;
                    }
                }

                $mapelGroups[$mapel]['jumlahDinilai']++;
                $mapelGroups[$mapel]['sum'] += $akhir;
                if ($tuntas) {
                    $mapelGroups[$mapel]['tuntasCount']++;
                } else {
                    $mapelGroups[$mapel]['belumTuntasCount']++;
                }
                if ($hasRemedial) {
                    $mapelGroups[$mapel]['remedialCount']++;
                }
                if ($hasPengayaan) {
                    $mapelGroups[$mapel]['pengayaanCount']++;
                }
            }

            foreach ($students as $student) {
                $studentScores[(int) $student->id]['nilai']['jumlahPenilaian']++;
            }

            $mapelGroups[$mapel]['jumlahPenilaian']++;
            $mapelGroups[$mapel]['guru'][(string) $assessment->nama_guru] = true;

            $assessments[] = [
                'id' => $pid,
                'namaGuru' => (string) $assessment->nama_guru,
                'mapel' => $mapel,
                'judul' => (string) $assessment->judul,
                'kategori' => (string) $assessment->kategori,
                'kkm' => $kkm,
                'tanggal' => (string) ($assessment->tanggal ?? ''),
                'semester' => (string) $assessment->semester,
                'tahunPelajaran' => (string) $assessment->tahun_pelajaran,
                'keterangan' => (string) ($assessment->keterangan ?? ''),
                'totalSiswa' => $count,
                'tuntasCount' => $tuntasCount,
                'belumTuntasCount' => $belumTuntasCount,
                'remedialCount' => $remedialCount,
                'pengayaanCount' => $pengayaanCount,
                'rataRata' => $count > 0 ? round($sum / $count, 1) : 0,
                'nilaiTertinggi' => $maxScore ?? 0,
                'nilaiTerendah' => $minScore ?? 0,
                'items' => $payloadItems,
            ];
        }

        $perMapel = array_values(array_map(function (array $group) {
            $guruNames = array_keys($group['guru']);
            sort($guruNames);

            return [
                'mapel' => $group['mapel'],
                'guru' => $guruNames,
                'jumlahPenilaian' => $group['jumlahPenilaian'],
                'jumlahDinilai' => $group['jumlahDinilai'],
                'tuntasCount' => $group['tuntasCount'],
                'belumTuntasCount' => $group['belumTuntasCount'],
                'remedialCount' => $group['remedialCount'],
                'pengayaanCount' => $group['pengayaanCount'],
                'rataRata' => $group['jumlahDinilai'] > 0 ? round($group['sum'] / $group['jumlahDinilai'], 1) : 0,
            ];
        }, $mapelGroups));

        // --- Catatan bimbingan wali kelas ---
        $catatanRows = DB::table('catatan_wali_kelas')
            ->where('kelas', $kelas)
            ->orderByDesc('tanggal')
            ->orderByDesc('id')
            ->get();
        $catatan = $catatanRows->map(fn ($row) => $this->catatanPayload($row))->all();

        $catatanCountByKey = [];
        foreach ($catatanRows as $row) {
            if ($row->siswa_id !== null) {
                $catatanCountByKey['id:'.(int) $row->siswa_id] = ($catatanCountByKey['id:'.(int) $row->siswa_id] ?? 0) + 1;
            } elseif ((string) $row->nama_siswa !== '') {
                $catatanCountByKey['key:'.(string) $row->nis.'|'.(string) $row->nama_siswa] =
                    ($catatanCountByKey['key:'.(string) $row->nis.'|'.(string) $row->nama_siswa] ?? 0) + 1;
            }
        }

        $siswaPayload = [];
        $perluPerhatian = 0;
        foreach ($students as $student) {
            $sid = (int) $student->id;
            $key = (string) $student->nis.'|'.(string) $student->nama;
            $att = $attendanceByKey[$key] ?? ['H' => 0, 'S' => 0, 'I' => 0, 'A' => 0];
            $attTotal = $att['H'] + $att['S'] + $att['I'] + $att['A'];
            $score = $studentScores[$sid];
            $dinilai = $score['nilai']['jumlahDinilai'];
            $needAttention = $score['nilai']['jumlahBelumTuntas'] > 0 || $score['nilai']['jumlahRemedial'] > 0;
            if ($needAttention) {
                $perluPerhatian++;
            }

            $siswaPayload[] = [
                'id' => $sid,
                'nis' => (string) ($student->nis ?? '-'),
                'nisn' => (string) ($student->nisn ?? ''),
                'nama' => (string) $student->nama,
                'jk' => $student->jk === 'P' ? 'P' : 'L',
                'presensi' => [
                    'hadir' => $att['H'],
                    'sakit' => $att['S'],
                    'izin' => $att['I'],
                    'alpa' => $att['A'],
                    'total' => $attTotal,
                    'persenHadir' => $attTotal > 0 ? round(($att['H'] / $attTotal) * 100, 1) : 0,
                ],
                'nilai' => $score['nilai'] + [
                    'rataRata' => $dinilai > 0 ? round($score['sum'] / $dinilai, 1) : 0,
                ],
                'jumlahCatatan' => ($catatanCountByKey['id:'.$sid] ?? 0)
                    + ($catatanCountByKey['key:'.$key] ?? 0),
            ];
        }

        $totalDetail = array_sum($attendanceTotals);

        return response()->json([
            'ok' => true,
            'kelas' => [
                'id' => (int) $kelasInfo->id,
                'tingkat' => (string) $kelasInfo->tingkat,
                'nama' => $kelas,
                'namaAlias' => (string) ($kelasInfo->nama_alias ?? ''),
                'waliKelas' => (string) ($kelasInfo->wali_kelas ?? ''),
                'jumlahSiswa' => count($siswaPayload),
            ],
            'tahunPelajaran' => $tahun,
            'semester' => $semester,
            'siswa' => $siswaPayload,
            'meetings' => $meetings,
            'assessments' => $assessments,
            'perMapel' => $perMapel,
            'catatan' => $catatan,
            'ringkasan' => [
                'totalSiswa' => count($siswaPayload),
                'totalPertemuan' => count($meetings),
                'hadir' => $attendanceTotals['H'],
                'sakit' => $attendanceTotals['S'],
                'izin' => $attendanceTotals['I'],
                'alpa' => $attendanceTotals['A'],
                'persenHadir' => $totalDetail > 0 ? round(($attendanceTotals['H'] / $totalDetail) * 100, 1) : 0,
                'totalPenilaian' => count($assessments),
                'totalMapel' => count($perMapel),
                'siswaPerluPerhatian' => $perluPerhatian,
                'totalRemedial' => array_sum(array_column($assessments, 'remedialCount')),
                'totalPengayaan' => array_sum(array_column($assessments, 'pengayaanCount')),
                'totalCatatan' => count($catatan),
            ],
        ]);
    }

    public function storeCatatan(Request $request): JsonResponse
    {
        $user = $request->user();
        $kelasBinaan = $this->kelasBinaan($user);
        $data = $this->validatedCatatan($request);

        $kelasInfo = $this->resolveKelas(trim((string) $data['kelas']), $kelasBinaan);
        if ($kelasInfo instanceof JsonResponse) {
            return $kelasInfo;
        }

        $kelas = (string) $kelasInfo->nama;
        $target = $this->resolveSiswaCatatan($data['siswaId'] ?? null, $kelas);
        if ($target instanceof JsonResponse) {
            return $target;
        }

        $now = now();
        $id = DB::table('catatan_wali_kelas')->insertGetId([
            'user_id' => $user->id,
            'nama_guru' => (string) $user->nama,
            'kelas' => $kelas,
            'siswa_id' => $target ? (int) $target->id : null,
            'nis' => $target ? (string) ($target->nis ?? '-') : '-',
            'nama_siswa' => $target ? (string) $target->nama : '',
            'tanggal' => $data['tanggal'],
            'kategori' => $data['kategori'],
            'catatan' => RichText::sanitize($data['catatan'], 5000),
            'tindak_lanjut' => trim((string) ($data['tindakLanjut'] ?? '')),
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json([
            'ok' => true,
            'id' => $id,
            'message' => 'Catatan bimbingan berhasil disimpan.',
        ], 201);
    }

    public function updateCatatan(Request $request, string $id): JsonResponse
    {
        $catatanId = Api::parseId($id);
        if (! $catatanId) {
            return response()->json(['ok' => false, 'message' => 'ID catatan tidak valid.'], 400);
        }

        $user = $request->user();
        $existing = DB::table('catatan_wali_kelas')
            ->where('id', $catatanId)
            ->where('user_id', $user->id)
            ->first();
        if (! $existing) {
            return response()->json(['ok' => false, 'message' => 'Catatan bimbingan tidak ditemukan.'], 404);
        }

        $kelasBinaan = $this->kelasBinaan($user);
        $data = $this->validatedCatatan($request);
        $kelasInfo = $this->resolveKelas(trim((string) $data['kelas']), $kelasBinaan);
        if ($kelasInfo instanceof JsonResponse) {
            return $kelasInfo;
        }
        $kelas = (string) $kelasInfo->nama;

        if ((string) $existing->kelas !== $kelas) {
            return response()->json([
                'ok' => false,
                'message' => 'Kelas catatan bimbingan tidak dapat dipindahkan.',
            ], 422);
        }

        $target = $this->resolveSiswaCatatan($data['siswaId'] ?? null, $kelas);
        if ($target instanceof JsonResponse) {
            return $target;
        }

        DB::table('catatan_wali_kelas')
            ->where('id', $catatanId)
            ->where('user_id', $user->id)
            ->update([
                'nama_guru' => (string) $user->nama,
                'siswa_id' => $target ? (int) $target->id : null,
                'nis' => $target ? (string) ($target->nis ?? '-') : '-',
                'nama_siswa' => $target ? (string) $target->nama : '',
                'tanggal' => $data['tanggal'],
                'kategori' => $data['kategori'],
                'catatan' => RichText::sanitize($data['catatan'], 5000),
                'tindak_lanjut' => trim((string) ($data['tindakLanjut'] ?? '')),
                'updated_at' => now(),
            ]);

        return response()->json([
            'ok' => true,
            'message' => 'Catatan bimbingan berhasil diperbarui.',
        ]);
    }

    public function destroyCatatan(Request $request, string $id): JsonResponse
    {
        $catatanId = Api::parseId($id);
        if (! $catatanId) {
            return response()->json(['ok' => false, 'message' => 'ID catatan tidak valid.'], 400);
        }

        $user = $request->user();
        $existing = DB::table('catatan_wali_kelas')
            ->select(['id', 'user_id', 'kelas'])
            ->where('id', $catatanId)
            ->where('user_id', $user->id)
            ->first();
        if (! $existing) {
            return response()->json(['ok' => false, 'message' => 'Catatan bimbingan tidak ditemukan.'], 404);
        }

        if (! $this->isKelasBinaan((string) $existing->kelas, $this->kelasBinaan($user))) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Anda bukan wali kelas %s.', (string) $existing->kelas),
            ], 403);
        }

        DB::table('catatan_wali_kelas')
            ->where('id', $catatanId)
            ->where('user_id', $user->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'message' => 'Catatan bimbingan berhasil dihapus.',
        ]);
    }

    /**
     * @return Collection<int, object>
     */
    private function kelasBinaan(User $user): Collection
    {
        $nama = mb_strtolower(trim((string) $user->nama));
        if ($nama === '') {
            return collect();
        }

        return DB::table('lembaga_kelas')
            ->select(['id', 'tingkat', 'nama', 'nama_alias', 'wali_kelas'])
            ->whereRaw('LOWER(TRIM(wali_kelas)) = ?', [$nama])
            ->where('wali_kelas', '<>', '')
            ->orderBy('tingkat')
            ->orderBy('nama')
            ->get();
    }

    private function isKelasBinaan(string $kelas, Collection $kelasBinaan): bool
    {
        return $kelasBinaan->contains(fn ($row) => strcasecmp((string) $row->nama, $kelas) === 0);
    }

    private function resolveKelas(string $kelas, Collection $kelasBinaan): mixed
    {
        if ($kelasBinaan->isEmpty()) {
            return response()->json([
                'ok' => false,
                'message' => 'Anda belum terdaftar sebagai wali kelas.',
            ], 403);
        }

        $target = $kelas !== '' ? $kelas : (string) $kelasBinaan->first()->nama;
        $match = $kelasBinaan->first(fn ($row) => strcasecmp((string) $row->nama, $target) === 0);
        if (! $match) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Anda bukan wali kelas %s.', $target),
            ], 403);
        }

        return $match;
    }

    private function resolveSiswaCatatan(mixed $siswaId, string $kelas): mixed
    {
        if ($siswaId === null || $siswaId === '') {
            return null;
        }

        $student = DB::table('siswa')
            ->select(['id', 'kelas', 'nis', 'nama'])
            ->where('id', (int) $siswaId)
            ->first();
        if (! $student || strcasecmp((string) $student->kelas, $kelas) !== 0) {
            return response()->json([
                'ok' => false,
                'message' => sprintf('Siswa tidak terdaftar di kelas %s.', $kelas),
                'errors' => ['siswaId' => [sprintf('Siswa tidak terdaftar di kelas %s.', $kelas)]],
            ], 422);
        }

        return $student;
    }

    /**
     * @return array<string, mixed>
     */
    private function validatedCatatan(Request $request): array
    {
        return $request->validate([
            'kelas' => ['required', 'string', 'max:50'],
            'tanggal' => ['required', 'date'],
            'siswaId' => ['nullable', 'integer', 'min:1'],
            'kategori' => ['required', 'string', 'max:40'],
            'catatan' => ['required', 'string', 'min:2', 'max:5000'],
            'tindakLanjut' => ['nullable', 'string', 'max:255'],
        ], [
            'kelas.required' => 'Kelas wajib dipilih.',
            'tanggal.required' => 'Tanggal wajib diisi.',
            'tanggal.date' => 'Tanggal tidak valid.',
            'kategori.required' => 'Kategori bimbingan wajib dipilih.',
            'catatan.required' => 'Catatan bimbingan wajib diisi.',
            'catatan.min' => 'Catatan bimbingan minimal 2 karakter.',
            'catatan.max' => 'Catatan bimbingan maksimal 5000 karakter.',
            'tindakLanjut.max' => 'Tindak lanjut maksimal 255 karakter.',
        ]);
    }

    private function catatanPayload(object $row): array
    {
        return [
            'id' => (int) $row->id,
            'userId' => (int) $row->user_id,
            'namaGuru' => (string) $row->nama_guru,
            'kelas' => (string) $row->kelas,
            'siswaId' => $row->siswa_id !== null ? (int) $row->siswa_id : null,
            'nis' => (string) ($row->nis ?? '-'),
            'namaSiswa' => (string) ($row->nama_siswa ?? ''),
            'tanggal' => (string) $row->tanggal,
            'kategori' => (string) $row->kategori,
            'catatan' => (string) $row->catatan,
            'tindakLanjut' => (string) ($row->tindak_lanjut ?? ''),
            'createdAt' => (string) ($row->created_at ?? ''),
            'updatedAt' => (string) ($row->updated_at ?? ''),
        ];
    }
}
