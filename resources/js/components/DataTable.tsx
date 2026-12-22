import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  MagnifyingGlass,
} from '@phosphor-icons/react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useId, useState, type ReactNode } from 'react';

type PrintColumnMeta = { printHidden?: boolean; printWidth?: string };

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  title?: ReactNode;
  subtitle?: ReactNode;
  searchPlaceholder?: string;
  emptyMessage?: string;
  caption?: string;
  pageSize?: number;
  pageSizeOptions?: number[];
  toolbarLeft?: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  hideToolbar?: boolean;
  /** Sembunyikan kotak pencarian (untuk tabel pendek yang seluruh barisnya muat). */
  hideSearch?: boolean;
  /** Sembunyikan keterangan "Menampilkan X entri" di bawah tabel. */
  hideFooterInfo?: boolean;
  /** Baris footer (mis. total) yang dirender sebagai <tfoot>. */
  footerRow?: ReactNode;
  /** Sembunyikan judul & toolbar tabel saat dokumen dicetak. */
  hideHeaderOnPrint?: boolean;
}

export function DataTable<TData>({
  data,
  columns,
  title,
  subtitle,
  searchPlaceholder = 'Cari data...',
  emptyMessage = 'Belum ada data.',
  caption,
  pageSize = 10,
  pageSizeOptions,
  toolbarLeft,
  searchValue,
  onSearchChange,
  hideToolbar = false,
  hideSearch = false,
  hideFooterInfo = false,
  footerRow,
  hideHeaderOnPrint = false,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [internalFilter, setInternalFilter] = useState('');
  const globalFilter = searchValue ?? internalFilter;
  const setGlobalFilter = onSearchChange ?? setInternalFilter;
  const captionId = useId();

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize },
    },
  });

  const rows = table.getRowModel().rows;
  const headerGroups = table.getHeaderGroups();
  const printColumns = (headerGroups[0]?.headers ?? []).filter(
    (header) => !(header.column.columnDef.meta as PrintColumnMeta | undefined)?.printHidden,
  );
  const hasPrintWidths = printColumns.some(
    (header) => (header.column.columnDef.meta as PrintColumnMeta | undefined)?.printWidth,
  );
  // Cetak menampilkan seluruh baris hasil filter/urut, bukan hanya halaman aktif.
  const printRows = table.getPrePaginationRowModel().rows;

  return (
    <div className="space-y-3">
      {!hideToolbar || title ? (
        <div
          className={`flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${
            hideHeaderOnPrint ? 'no-print' : ''
          }`}
        >
          <div className="flex min-w-0 flex-col gap-2 max-sm:items-center max-sm:text-center sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            {title ? (
              <div>
                <h2 className="text-sm font-semibold sm:text-base">{title}</h2>
                {subtitle ? <div className="text-[10px] text-[var(--text-muted)] sm:text-xs">{subtitle}</div> : null}
              </div>
            ) : null}
            {!hideToolbar && (toolbarLeft || (pageSizeOptions && pageSizeOptions.length > 0)) ? (
              <div className="flex flex-wrap items-center gap-2 max-sm:justify-center no-print">
                {toolbarLeft}
                {pageSizeOptions && pageSizeOptions.length > 0 ? (
                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <select
                      aria-label="Jumlah baris per halaman"
                      value={table.getState().pagination.pageSize}
                      onChange={(e) => table.setPageSize(Number(e.target.value))}
                      className="min-h-[34px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text)]"
                    >
                      {pageSizeOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <span>baris</span>
                  </label>
                ) : null}
              </div>
            ) : null}
          </div>
          {!hideToolbar && !hideSearch ? (
            <div className="flex min-w-0 flex-col gap-1.5 no-print sm:items-end">
              <search className="relative w-full sm:w-64">
                <MagnifyingGlass
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                />
                <input
                  type="search"
                  value={globalFilter}
                  onChange={(e) => setGlobalFilter(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full min-h-[38px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] pl-9 pr-3 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20"
                />
              </search>
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        tabIndex={0}
        role="region"
        aria-label={caption ? undefined : 'Tabel Data'}
        aria-labelledby={caption ? captionId : undefined}
        data-empty={rows.length === 0 ? '' : undefined}
        className="table-wrapper no-print rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]"
      >
        <table className="w-full text-left font-sans text-[10px] sm:text-xs">
          {caption ? (
            <caption id={captionId} className="sr-only">
              {caption}
            </caption>
          ) : null}
          {hasPrintWidths ? (
            <colgroup className="print-colgroup">
              {printColumns.map((header) => (
                <col
                  key={header.id}
                  style={{
                    width: (header.column.columnDef.meta as PrintColumnMeta | undefined)
                      ?.printWidth,
                  }}
                />
              ))}
            </colgroup>
          ) : null}
          <thead className="bg-[var(--surface-muted)] font-sans text-[13px] font-normal tracking-normal text-[var(--text-muted)]">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const printHidden = (header.column.columnDef.meta as
                    | PrintColumnMeta
                    | undefined)?.printHidden;
                  const isActionCol = header.column.id === 'aksi';
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                      }
                      className={`border-b border-r border-[var(--border-subtle)] last:border-r-0 bg-[var(--surface-muted)] px-2 py-1.5 align-middle font-sans text-[13px] font-normal tracking-normal text-[var(--text-muted)] whitespace-nowrap sm:px-3.5 sm:py-2.5 ${
                        isActionCol ? 'w-[1%] text-center' : ''
                      } ${
                        printHidden ? 'no-print' : ''
                      }`}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          aria-description="Dapat diurutkan"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 font-[inherit] text-[length:inherit] font-[number:inherit] tracking-[inherit] uppercase text-inherit hover:text-[var(--text)] cursor-pointer"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <CaretUp size={13} aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <CaretDown size={13} aria-hidden="true" />
                          ) : null}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-6 text-center text-[10px] text-[var(--text-muted)] sm:px-4 sm:py-8 sm:text-xs"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="group transition-colors hover:bg-[var(--surface-muted)]/70">
                  {row.getVisibleCells().map((cell) => {
                    const printHidden = (cell.column.columnDef.meta as
                      | PrintColumnMeta
                      | undefined)?.printHidden;
                    const isActionCol = cell.column.id === 'aksi';
                    return (
                      <td
                        key={cell.id}
                        className={`border-b border-r border-[var(--border-subtle)] last:border-r-0 group-last:border-b-0 px-2 py-1.5 align-middle text-[10px] text-[var(--text)] sm:px-3.5 sm:py-2.5 sm:text-xs ${
                          isActionCol ? 'w-[1%] text-center' : ''
                        } ${
                          printHidden ? 'no-print' : ''
                        }`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {footerRow ? (
            <tfoot className="bg-[var(--surface-muted)] font-semibold text-[var(--text)]">
              {footerRow}
            </tfoot>
          ) : null}
        </table>
      </div>

      <div className="print-only">
        <table>
          {hasPrintWidths ? (
            <colgroup className="print-colgroup">
              {printColumns.map((header) => (
                <col
                  key={header.id}
                  style={{
                    width: (header.column.columnDef.meta as PrintColumnMeta | undefined)
                      ?.printWidth,
                  }}
                />
              ))}
            </colgroup>
          ) : null}
          <thead>
            {headerGroups.map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta as PrintColumnMeta | undefined;
                  if (meta?.printHidden) return null;
                  return (
                    <th key={header.id} scope="col">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {printRows.length === 0 ? (
              <tr>
                <td colSpan={printColumns.length} className="text-center">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              printRows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta as PrintColumnMeta | undefined;
                    if (meta?.printHidden) return null;
                    return (
                      <td key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {footerRow ? <tfoot>{footerRow}</tfoot> : null}
        </table>
      </div>

      {!hideFooterInfo && table.getPageCount() > 1 ? (
        <div className="flex flex-wrap items-center justify-end gap-2 text-[10px] text-[var(--text-muted)] sm:text-xs no-print">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                aria-label="Halaman sebelumnya"
                className="inline-flex min-h-[32px] min-w-[30px] items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-1.5 sm:min-h-[42px] sm:min-w-[36px] sm:px-2 disabled:opacity-40 cursor-pointer"
              >
                <CaretLeft size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                aria-label="Halaman berikutnya"
                className="inline-flex min-h-[32px] min-w-[30px] items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-1.5 sm:min-h-[42px] sm:min-w-[36px] sm:px-2 disabled:opacity-40 cursor-pointer"
              >
                <CaretRight size={15} aria-hidden="true" />
              </button>
            </div>
        </div>
      ) : null}
    </div>
  );
}

