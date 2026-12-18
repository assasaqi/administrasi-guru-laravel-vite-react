/**
 * Helper ekspor CSV & salin TSV dengan proteksi CSV Formula Injection
 * (mencegah karakter awal =, +, -, @, tab, atau CR dieksekusi aplikasi spreadsheet).
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str !== '' && FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  return `"${safe.replaceAll('"', '""')}"`;
}

export function escapeTsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  return safe.replaceAll(/\r?\n|\t/g, ' ');
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const head = headers.map((h) => escapeCsvCell(h)).join(',');
  const body = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return `\ufeff${[head, ...body].join('\r\n')}`;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const csv = buildCsv(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function copyTsv(headers: string[], rows: unknown[][]): Promise<boolean> {
  const lines = [
    headers.map((h) => escapeTsvCell(h)).join('\t'),
    ...rows.map((row) => row.map((cell) => escapeTsvCell(cell)).join('\t')),
  ].join('\n');

  if (!navigator.clipboard?.writeText) {
    return false;
  }
  await navigator.clipboard.writeText(lines);
  return true;
}
