import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsvCell, escapeTsvCell, sanitizeSpreadsheetCell } from '../lib/csv';

describe('csv spreadsheet protection', () => {
  it('neutralizes leading formula trigger characters', () => {
    expect(sanitizeSpreadsheetCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeSpreadsheetCell('+62812')).toBe("'+62812");
    expect(sanitizeSpreadsheetCell('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell('\tcmd')).toBe("'\tcmd");
    expect(sanitizeSpreadsheetCell('\rcmd')).toBe("'\rcmd");
    expect(sanitizeSpreadsheetCell('Budi Santoso')).toBe('Budi Santoso');
  });

  it('escapes quotes in CSV and strips tabs/newlines in TSV', () => {
    expect(escapeCsvCell('=1+1')).toBe('"\'=1+1"');
    expect(escapeCsvCell('Kata "Penting"')).toBe('"Kata ""Penting"""');
    expect(escapeTsvCell("Baris 1\nBaris\t2")).toBe('Baris 1 Baris 2');
  });

  it('builds UTF-8 BOM CSV with CRLF line endings', () => {
    const csv = buildCsv(['No', 'Nama'], [['1', '=Evil'], ['2', 'Ahmad']]);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('"1","\'=Evil"');
    expect(csv).toContain('\r\n');
  });
});
