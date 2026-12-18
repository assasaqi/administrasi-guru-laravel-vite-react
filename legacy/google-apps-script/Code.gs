/**
 * Sistem Digitalisasi Perangkat Pelaksanaan Pembelajaran Guru Madrasah
 * Backend Google Apps Script (Container-bound ke Google Sheets)
 */

const SHEET_AKUN = 'Akun_Guru';
const SHEET_JURNAL = 'Jurnal_KBM';
const SHEET_LAPORAN = 'Laporan_Cetak';
const SESSION_TTL_SECONDS = 28800; // 8 jam

const JURNAL_HEADERS = [
  'Timestamp',
  'Username',
  'Tanggal Pelaksanaan',
  'Nama Guru',
  'Mata Pelajaran',
  'Kelas / Rombel',
  'Jam Pelajaran Ke-',
  'Tujuan Pembelajaran (TP) / Materi Pokok',
  'Bahan Ajar / Media Pembelajaran',
  'Penggunaan LKPD',
  'Tautan / Referensi',
  'Jumlah Total Siswa',
  'Jumlah Siswa Hadir',
  'Daftar Siswa Tidak Hadir & Keterangan',
  'Status Keterlaksanaan Pembelajaran',
  'Catatan Kejadian Khusus / Tindak Lanjut'
];

/**
 * Entry point Web App.
 */
function doGet() {
  ensureSheetsExist_();
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Jurnal Pelaksanaan Pembelajaran & Presensi Harian Madrasah')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Fungsi setup manual / otomatis untuk menyiapkan tab Akun_Guru, Jurnal_KBM, dan Laporan_Cetak.
 */
function setupSheets() {
  ensureSheetsExist_();
  return 'Setup tab Akun_Guru, Jurnal_KBM, dan Laporan_Cetak berhasil.';
}

/**
 * Membuat tab yang diperlukan jika belum ada.
 */
function ensureSheetsExist_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let akunSheet = ss.getSheetByName(SHEET_AKUN);
  if (!akunSheet) {
    akunSheet = ss.insertSheet(SHEET_AKUN);
    akunSheet.appendRow(['Username', 'Password', 'Nama Guru', 'Mata Pelajaran Default', 'Status']);
    akunSheet.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#e8f0fe');
    akunSheet.setFrozenRows(1);
    // Format kolom Password sebagai teks agar angka/karakter di depan tidak berubah otomatis
    akunSheet.getRange('B:B').setNumberFormat('@');
    akunSheet.appendRow(['gurutik', 'tik12345', 'Guru TIK (Edit Nama)', 'Informatika', 'Aktif']);
    akunSheet.appendRow(['guru2', 'guru12345', 'Guru 2 (Edit Nama)', 'Matematika', 'Aktif']);
  }

  let jurnalSheet = ss.getSheetByName(SHEET_JURNAL);
  if (!jurnalSheet) {
    jurnalSheet = ss.insertSheet(SHEET_JURNAL);
    jurnalSheet.appendRow(JURNAL_HEADERS);
    jurnalSheet.getRange(1, 1, 1, JURNAL_HEADERS.length).setFontWeight('bold').setBackground('#e8f0fe');
    jurnalSheet.setFrozenRows(1);
  }

  let laporanSheet = ss.getSheetByName(SHEET_LAPORAN);
  if (!laporanSheet) {
    laporanSheet = ss.insertSheet(SHEET_LAPORAN);
    laporanSheet.getRange('A1').setValue('KEMENTERIAN AGAMA REPUBLIK INDONESIA').setFontWeight('bold').setFontSize(12);
    laporanSheet.getRange('A2').setValue('MADRASAH (EDIT NAMA MADRASAH)').setFontWeight('bold').setFontSize(11);
    laporanSheet.getRange('A3').setValue('JURNAL PELAKSANAAN PEMBELAJARAN & PRESENSI HARIAN').setFontWeight('bold');
    laporanSheet.getRange('A5').setFormula(
      '=IFERROR(QUERY(' + SHEET_JURNAL + '!A1:P, "SELECT C, D, E, F, G, H, L, M, N, O WHERE C IS NOT NULL ORDER BY C DESC", 1), "Belum ada data jurnal.")'
    );
    laporanSheet.getRange('B25').setValue('Mengetahui,');
    laporanSheet.getRange('B26').setValue('Kepala Madrasah');
    laporanSheet.getRange('B30').setValue('( _________________________ )');
    laporanSheet.getRange('H25').setValue('Madrasah, ......................');
    laporanSheet.getRange('H26').setValue('Guru Mata Pelajaran');
    laporanSheet.getRange('H30').setValue('( _________________________ )');
  }
}

/**
 * Autentikasi guru menggunakan Username & Password pada tab Akun_Guru.
 * @param {string} username
 * @param {string} password
 * @return {Object}
 */
function authenticateUser(username, password) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  if (!cleanUser || !cleanPass) {
    return { ok: false, message: 'Username dan Password wajib diisi.' };
  }

  ensureSheetsExist_();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_AKUN);
  const rows = sheet.getDataRange().getDisplayValues();

  for (let i = 1; i < rows.length; i++) {
    const rowUser = String(rows[i][0] || '').trim().toLowerCase();
    const rowPass = String(rows[i][1] || '').trim();
    const rowNama = String(rows[i][2] || '').trim();
    const rowMapel = String(rows[i][3] || '').trim();
    const rowStatus = String(rows[i][4] || '').trim().toLowerCase();

    if (rowUser === cleanUser && rowPass === cleanPass) {
      if (rowStatus !== 'aktif') {
        return { ok: false, message: 'Akun Anda sedang nonaktif. Hubungi admin madrasah.' };
      }

      const token = Utilities.getUuid();
      const userObj = {
        username: rowUser,
        nama: rowNama || rowUser,
        mapel: rowMapel || ''
      };
      CacheService.getScriptCache().put('sess_' + token, JSON.stringify(userObj), SESSION_TTL_SECONDS);

      return { ok: true, token: token, user: userObj };
    }
  }

  return { ok: false, message: 'Username atau Password tidak sesuai.' };
}

/**
 * Menghapus sesi login dari cache.
 * @param {string} token
 */
function logoutUser(token) {
  if (token) {
    CacheService.getScriptCache().remove('sess_' + String(token));
  }
  return { ok: true };
}

/**
 * Mengambil data user dari token sesi yang valid.
 * @param {string} token
 * @return {Object|null}
 */
function getSessionUser_(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('sess_' + String(token));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * Menyimpan entri jurnal KBM ke sheet Jurnal_KBM secara atomik.
 * @param {string} token
 * @param {Object} payload
 * @return {Object}
 */
function submitJurnal(token, payload) {
  const user = getSessionUser_(token);
  if (!user) {
    return {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Sesi Anda telah berakhir. Silakan login kembali.'
    };
  }

  const validationError = validatePayload_(payload);
  if (validationError) {
    return { ok: false, message: validationError };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    ensureSheetsExist_();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JURNAL);

    const jamStr = payload.jamKe.join(', ');
    const bahanStr = payload.bahanAjar.join(', ');

    sheet.appendRow([
      new Date(),
      user.username,
      String(payload.tanggal).trim(),
      user.nama,
      String(payload.mapel).trim(),
      String(payload.kelas).trim(),
      jamStr,
      String(payload.tujuanPembelajaran).trim(),
      bahanStr,
      String(payload.lkpd).trim(),
      String(payload.tautan || '').trim(),
      Number(payload.totalSiswa),
      Number(payload.siswaHadir),
      String(payload.daftarTidakHadir).trim(),
      String(payload.statusKeterlaksanaan).trim(),
      String(payload.catatanKhusus || '').trim()
    ]);

    return {
      ok: true,
      message: 'Data Jurnal Mengajar dan Presensi kelas telah berhasil direkam ke dalam sistem administrasi madrasah.'
    };
  } catch (err) {
    return {
      ok: false,
      message: 'Gagal menyimpan data karena antrean sistem penuh. Silakan coba beberapa saat lagi.'
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Validasi input server-side di trust boundary.
 * @param {Object} p
 * @return {string|null}
 */
function validatePayload_(p) {
  if (!p || typeof p !== 'object') return 'Data formulir tidak valid.';
  if (!String(p.tanggal || '').trim()) return 'Tanggal Pelaksanaan wajib diisi.';
  if (!String(p.mapel || '').trim()) return 'Mata Pelajaran wajib dipilih.';
  if (!String(p.kelas || '').trim()) return 'Kelas / Rombel wajib dipilih.';
  if (!Array.isArray(p.jamKe) || p.jamKe.length === 0) return 'Pilih minimal 1 Jam Pelajaran.';
  if (!String(p.tujuanPembelajaran || '').trim()) return 'Tujuan Pembelajaran / Materi Pokok wajib diisi.';
  if (!Array.isArray(p.bahanAjar) || p.bahanAjar.length === 0) return 'Pilih minimal 1 Bahan Ajar / Media Pembelajaran.';
  if (!String(p.lkpd || '').trim()) return 'Penggunaan LKPD wajib dipilih.';

  const total = Number(p.totalSiswa);
  const hadir = Number(p.siswaHadir);
  if (!Number.isInteger(total) || total <= 0) return 'Jumlah Total Siswa harus berupa angka bulat lebih dari 0.';
  if (!Number.isInteger(hadir) || hadir < 0) return 'Jumlah Siswa Hadir harus berupa angka bulat minimal 0.';
  if (hadir > total) return 'Jumlah Siswa Hadir tidak boleh melebihi Jumlah Total Siswa.';

  if (!String(p.daftarTidakHadir || '').trim()) return 'Daftar Siswa Tidak Hadir wajib diisi (tulis "Nihil" jika hadir semua).';
  if (!String(p.statusKeterlaksanaan || '').trim()) return 'Status Keterlaksanaan Pembelajaran wajib dipilih.';

  return null;
}

/**
 * Mengambil 30 riwayat jurnal terbaru milik guru yang sedang login.
 * @param {string} token
 * @return {Object}
 */
function getMyHistory(token) {
  const user = getSessionUser_(token);
  if (!user) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Sesi berakhir. Silakan login ulang.' };
  }

  ensureSheetsExist_();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_JURNAL);
  const rows = sheet.getDataRange().getDisplayValues();
  const mine = [];

  for (let i = rows.length - 1; i >= 1 && mine.length < 30; i--) {
    if (String(rows[i][1] || '').trim().toLowerCase() === user.username) {
      mine.push({
        timestamp: rows[i][0],
        tanggal: rows[i][2],
        mapel: rows[i][4],
        kelas: rows[i][5],
        jamKe: rows[i][6],
        materi: rows[i][7],
        hadir: rows[i][12] + '/' + rows[i][11],
        status: rows[i][14]
      });
    }
  }

  return { ok: true, items: mine };
}
