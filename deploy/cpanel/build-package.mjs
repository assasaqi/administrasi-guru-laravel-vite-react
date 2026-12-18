#!/usr/bin/env node
/**
 * Membuat paket ZIP siap unggah untuk cPanel.
 *
 * Pemakaian:
 *   node deploy/cpanel/build-package.mjs
 *   node deploy/cpanel/build-package.mjs --skip-dump
 *
 * Hasil:
 *   release/administrasi-guru-cpanel-YYYYMMDD.zip
 *   release/database-lokal-YYYYMMDD.sql  (opsional, bila mysqldump tersedia)
 */
import { cp, mkdir, rm, writeFile, copyFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');
const buildRoot = path.join(root, 'build', 'cpanel');
const stage = path.join(buildRoot, 'administrasi-guru');
const releaseDir = path.join(root, 'release');
const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
const zipName = `administrasi-guru-cpanel-${stamp}.zip`;
const zipPath = path.join(releaseDir, zipName);
const skipDump = process.argv.includes('--skip-dump');

/** Cari binary PHP: PATH, env PHP_BINARY, lalu instalasi Laragon. */
function resolvePhp() {
  if (process.env.PHP_BINARY && existsSync(process.env.PHP_BINARY)) return process.env.PHP_BINARY;
  const probe = spawnSync('php', ['-v'], { encoding: 'utf8' });
  if (probe.status === 0) return 'php';
  const laragon = 'C:/laragon/bin/php';
  if (existsSync(laragon)) {
    const candidates = readdirSync(laragon)
      .map((dir) => path.join(laragon, dir, 'php.exe'))
      .filter((file) => existsSync(file))
      .sort();
    if (candidates.length) return candidates[candidates.length - 1];
  }
  return 'php';
}
const phpBin = resolvePhp();

const log = (msg) => console.log(`[paket] ${msg}`);

function fail(msg) {
  console.error(`\n[GAGAL] ${msg}`);
  process.exit(1);
}

function readEnvFile(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[m[1]] = value;
  }
  return out;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    ...options,
  });
  return result;
}

// ---------------------------------------------------------------------------
// 1. Siapkan folder staging
// ---------------------------------------------------------------------------
log('membersihkan folder staging...');
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await mkdir(releaseDir, { recursive: true });

if (!existsSync(path.join(root, 'public', 'build', 'manifest.json'))) {
  fail('public/build belum ada. Jalankan "npm run build" terlebih dahulu.');
}

const skipNames = new Set([
  '.git',
  '.gitattributes',
  '.npmrc',
  'node_modules',
  'vendor', // vendor disalin/di-install terpisah
  '.env',
  'hot', // penanda Vite dev server
  '.DS_Store',
  'Thumbs.db',
]);

const skipPaths = new Set([
  path.join('database', 'database.sqlite'),
]);

function shouldCopy(src) {
  const base = path.basename(src);
  if (skipNames.has(base)) return false;
  if (base.endsWith('.log')) return false;
  const rel = path.relative(root, src);
  if (skipPaths.has(rel)) return false;
  return true;
}

const entries = [
  'app',
  'bootstrap',
  'config',
  'database',
  'deploy',
  'public',
  'resources',
  'routes',
  'storage',
  'artisan',
  'composer.json',
  'composer.lock',
  'README.md',
];

log('menyalin berkas aplikasi...');
for (const entry of entries) {
  const src = path.join(root, entry);
  if (!existsSync(src)) {
    log(`lewati (tidak ada): ${entry}`);
    continue;
  }
  await cp(src, path.join(stage, entry), { recursive: true, filter: shouldCopy });
}

// ---------------------------------------------------------------------------
// 2. Bersihkan berkas runtime & siapkan folder yang harus writable
// ---------------------------------------------------------------------------
const writableDirs = [
  'storage/app/public',
  'storage/framework/cache/data',
  'storage/framework/sessions',
  'storage/framework/views',
  'storage/logs',
  'bootstrap/cache',
];

for (const dir of writableDirs) {
  const target = path.join(stage, dir);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, '.gitignore'), '*\n!.gitignore\n', 'utf8');
}

// Hapus public/hot bila ikut tersalin (mencegah Laravel mencari Vite dev server).
await rm(path.join(stage, 'public', 'hot'), { force: true });

// ---------------------------------------------------------------------------
// 3. Vendor: coba composer --no-dev, fallback salin vendor lokal
// ---------------------------------------------------------------------------
const composerPhar = [
  'C:/laragon/bin/composer/composer.phar',
  'C:/ProgramData/ComposerSetup/bin/composer.phar',
].find((p) => existsSync(p));

let vendorReady = false;
if (composerPhar) {
  log('mencoba "composer install --no-dev" di staging...');
  const res = run(phpBin, [
    composerPhar,
    'install',
    '--no-dev',
    '--no-interaction',
    '--prefer-dist',
    '--optimize-autoloader',
    '--no-scripts',
  ], { cwd: stage, timeout: 300_000 });
  if (res.status === 0 && existsSync(path.join(stage, 'vendor', 'autoload.php'))) {
    log('vendor produksi (tanpa paket dev) berhasil dibuat.');
    vendorReady = true;
  } else {
    log('composer gagal/dilewati, memakai salinan vendor lokal.');
    const detail = [res.error?.message, res.stderr, res.stdout].filter(Boolean).join('\n').trim().split(/\r?\n/).filter(Boolean).slice(-6).join(' | ');
    if (detail) log(`detail composer: ${detail}`);
    await rm(path.join(stage, 'vendor'), { recursive: true, force: true });
  }
}

if (!vendorReady) {
  if (!existsSync(path.join(root, 'vendor', 'autoload.php'))) {
    fail('vendor lokal tidak ditemukan. Jalankan "composer install".');
  }
  log('menyalin folder vendor...');
  await cp(path.join(root, 'vendor'), path.join(stage, 'vendor'), { recursive: true });
}

// ---------------------------------------------------------------------------
// 4. Contoh .env produksi
// ---------------------------------------------------------------------------
const envExample = path.join(root, 'deploy', 'cpanel', '.env.production.example');
if (existsSync(envExample)) {
  await copyFile(envExample, path.join(stage, '.env.production.example'));
  await copyFile(envExample, path.join(stage, '.env.example'));
} else {
  fail('deploy/cpanel/.env.production.example tidak ditemukan.');
}

// Pastikan tidak ada .env asli yang terbawa.
await rm(path.join(stage, '.env'), { force: true });

// ---------------------------------------------------------------------------
// 5. Dump database lokal (opsional, untuk memindahkan data yang sudah ada)
// ---------------------------------------------------------------------------
let dumpPath = null;
if (!skipDump) {
  const env = readEnvFile(path.join(root, '.env'));
  const mysqlBin = [
    'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin',
    'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql.exe',
  ];
  const mysqldump = [
    'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysqldump.exe',
  ].find((p) => existsSync(p));

  if (mysqldump && env.DB_DATABASE) {
    const database = env.DB_DATABASE;
    const mysqlCli = mysqldump.replace(/mysqldump(\.exe)?$/i, (m) =>
      m.toLowerCase().includes('.exe') ? 'mysql.exe' : 'mysql',
    );
    const schemaOnly = [
      'laravel_sessions',
      'cache',
      'cache_locks',
      'jobs',
      'job_batches',
      'failed_jobs',
    ];
    const excluded = ['sessions', ...schemaOnly];
    const args = [
      `--host=${env.DB_HOST || '127.0.0.1'}`,
      `--port=${env.DB_PORT || '3306'}`,
      `--user=${env.DB_USERNAME || 'root'}`,
      '--default-character-set=utf8mb4',
      '--single-transaction',
      '--skip-lock-tables',
      '--no-tablespaces',
      '--add-drop-table',
      '--routines',
      ...excluded.map((t) => `--ignore-table=${database}.${t}`),
      database,
    ];
    log('membuat dump database lokal (tanpa data sesi/antrean)...');
    const outFile = path.join(releaseDir, `database-lokal-${stamp}.sql`);
    const envWithPassword = { ...process.env, MYSQL_PWD: env.DB_PASSWORD ?? '' };
    const res = spawnSync(mysqldump, [...args, `--result-file=${outFile}`], {
      encoding: 'utf8',
      env: envWithPassword,
      maxBuffer: 100 * 1024 * 1024,
    });

    if (res.status === 0 && existsSync(outFile)) {
      // Tabel framework tetap dibutuhkan (sesi, cache) tetapi cukup strukturnya.
      const tablesRes = spawnSync(mysqlCli, [
        `--host=${env.DB_HOST || '127.0.0.1'}`,
        `--port=${env.DB_PORT || '3306'}`,
        `--user=${env.DB_USERNAME || 'root'}`,
        '-N',
        '-e',
        'SHOW TABLES',
        database,
      ], { encoding: 'utf8', env: envWithPassword });
      const existing = new Set(
        (tablesRes.stdout || '').split(/\r?\n/).map((t) => t.trim()).filter(Boolean),
      );

      let appended = 0;
      for (const table of schemaOnly) {
        if (!existing.has(table)) continue;
        const schemaRes = spawnSync(mysqldump, [
          `--host=${env.DB_HOST || '127.0.0.1'}`,
          `--port=${env.DB_PORT || '3306'}`,
          `--user=${env.DB_USERNAME || 'root'}`,
          '--no-data',
          '--no-tablespaces',
          '--add-drop-table',
          database,
          table,
        ], { encoding: 'utf8', env: envWithPassword });
        if (schemaRes.status === 0) {
          const { appendFile } = await import('node:fs/promises');
          await appendFile(outFile, `\n--\n-- Struktur tabel \`${table}\`\n--\n${schemaRes.stdout || ''}`, 'utf8');
          appended += 1;
        }
      }

      dumpPath = outFile;
      log(`struktur tabel framework ditambahkan: ${appended}`);
    } else {
      log(`dump database gagal (dilewati): ${(res.stderr || '').trim().split('\n')[0]}`);
    }
    if (dumpPath) {
      await mkdir(path.join(stage, 'database'), { recursive: true });
      await copyFile(dumpPath, path.join(stage, 'database', 'import-data-lokal.sql'));
      log(`dump database: ${path.relative(root, dumpPath)}`);
    }
  } else {
    log('mysqldump tidak ditemukan, dump database dilewati.');
  }
}

// ---------------------------------------------------------------------------
// 6. Buat ZIP
// ---------------------------------------------------------------------------
log('membuat arsip ZIP...');
await rm(zipPath, { force: true });
const winTar = 'C:/Windows/System32/tar.exe';
let zipped = false;
if (existsSync(winTar)) {
  const res = spawnSync(winTar, ['-a', '-c', '-f', zipPath, '-C', buildRoot, 'administrasi-guru'], {
    encoding: 'utf8',
  });
  zipped = res.status === 0 && existsSync(zipPath);
  if (!zipped) log(`tar gagal: ${(res.stderr || res.stdout || '').trim()}`);
}
if (!zipped) {
  const ps = spawnSync('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${stage.replaceAll("'", "''")}' -DestinationPath '${zipPath.replaceAll("'", "''")}' -Force`,
  ], { encoding: 'utf8', timeout: 600_000 });
  zipped = ps.status === 0 && existsSync(zipPath);
  if (!zipped) fail(`gagal membuat ZIP: ${(ps.stderr || ps.stdout || '').trim()}`);
}

const sizeMb = (statSync(zipPath).size / (1024 * 1024)).toFixed(1);
log(`selesai: ${path.relative(root, zipPath)} (${sizeMb} MB)`);
if (dumpPath) log(`data opsional: ${path.relative(root, dumpPath)} (juga ada di dalam ZIP)`);

if (!process.argv.includes('--keep-staging')) {
  await rm(buildRoot, { recursive: true, force: true });
  log('folder staging dibersihkan.');
}
console.log('\nLangkah berikutnya: baca deploy/cpanel/README.md');
