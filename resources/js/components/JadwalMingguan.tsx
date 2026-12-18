import {
  buildJamSlotRanges,
  formatJamDayRange,
  HARI_OPTIONS,
  parseJamSlots,
  TOTAL_JAM_PELAJARAN,
  type JadwalItem,
} from '@madrasah/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '../lib/api';

const JAM_SLOTS = Array.from({ length: TOTAL_JAM_PELAJARAN }, (_, idx) => idx + 1);

function kelasChipColor(kelas: string): string {
  if (kelas.startsWith('VII-A')) return 'bg-fern-500/15 text-fern-800 border-fern-400/60';
  if (kelas.startsWith('VII-B')) return 'bg-fern-200/60 text-fern-800 border-fern-300';
  if (kelas.startsWith('VIII-A')) return 'bg-fern-100 text-fern-700 border-fern-300';
  if (kelas.startsWith('VIII-B')) return 'bg-fern-400/15 text-fern-800 border-fern-400';
  if (kelas.startsWith('IX-A')) return 'bg-fern-300/30 text-fern-900 border-fern-300';
  return 'bg-fern-900/10 text-fern-900 border-fern-400/50';
}

interface JadwalMingguanProps {
  items: JadwalItem[];
}

export function JadwalMingguan({ items }: JadwalMingguanProps) {
  const [kelasFilter, setKelasFilter] = useState('');

  const jamQuery = useQuery({ queryKey: ['jam-belajar'], queryFn: () => api.listJamBelajar() });
  const jamByHari = useMemo(() => {
    const map = new Map<string, { jamMasuk: string; jamPulang: string }>();
    for (const item of jamQuery.data?.items ?? []) map.set(item.hari, item);
    return map;
  }, [jamQuery.data]);

  const jamRangesByHari = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const hari of HARI_OPTIONS) {
      const item = jamByHari.get(hari);
      map.set(hari, item ? buildJamSlotRanges(item.jamMasuk, item.jamPulang) : []);
    }
    return map;
  }, [jamByHari]);

  const seragamJam = useMemo(() => {
    const list = HARI_OPTIONS.map((hari) => jamByHari.get(hari));
    const first = list[0];
    if (!first) return false;
    return list.every(
      (item) => item && item.jamMasuk === first.jamMasuk && item.jamPulang === first.jamPulang,
    );
  }, [jamByHari]);

  const kelasOptions = useMemo(
    () => Array.from(new Set(items.map((item) => item.kelas))).sort((a, b) => a.localeCompare(b)),
    [items],
  );
  const activeKelas = kelasFilter || kelasOptions[0] || '';

  const filtered = useMemo(
    () => (activeKelas ? items.filter((item) => item.kelas === activeKelas) : items),
    [items, activeKelas],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {kelasOptions.length > 1 ? (
          <select
            aria-label="Filter kelas"
            value={activeKelas}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-[11px] font-semibold text-[var(--text)] sm:text-xs"
          >
            {kelasOptions.map((kelas) => (
              <option key={kelas} value={kelas}>
                {kelas}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
          Belum ada jadwal mengajar tersimpan.
        </p>
      ) : null}

      <div
        tabIndex={0}
        role="region"
        aria-label="Kalender jadwal mengajar mingguan"
        className="table-wrapper rounded-xl border border-[var(--border-subtle)]"
      >
        <table
          className="w-full table-fixed text-left text-[10px] sm:text-xs"
          style={{ minWidth: 840 }}
        >
          <thead className="bg-[var(--surface-muted)] text-[13px] font-normal uppercase text-[var(--text-muted)] sm:text-xs">
            <tr>
              <th scope="col" className="w-24 border-b border-r border-[var(--border-subtle)] px-2 py-1.5 sm:px-3 sm:py-2.5">
                Jam Ke-
              </th>
              {HARI_OPTIONS.map((hari) => {
                const range = formatJamDayRange(jamByHari.get(hari));
                return (
                  <th
                    key={hari}
                    scope="col"
                    className="border-b border-r border-[var(--border-subtle)] px-2 py-1.5 last:border-r-0 sm:px-3 sm:py-2.5"
                  >
                    <span className="block">{hari}</span>
                    {range ? (
                      <span className="mt-0.5 block text-[11px] font-normal normal-case text-[var(--text-muted)]">
                        {range}
                      </span>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {JAM_SLOTS.map((slot) => (
              <tr key={slot} className="group">
                <th
                  scope="row"
                  className="border-b border-r border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-2 py-1.5 text-left align-top font-normal whitespace-nowrap text-[var(--text-muted)] group-last:border-b-0 sm:px-3 sm:py-2"
                >
                  <span className="block">Jam ke-{slot}</span>
                  {seragamJam ? (
                    <span className="mt-0.5 block text-[11px] font-normal leading-none text-[var(--text-muted)]">
                      {jamRangesByHari.get(HARI_OPTIONS[0])?.[slot - 1] ?? ''}
                    </span>
                  ) : null}
                </th>
                {HARI_OPTIONS.map((hari) => {
                  const slotItems = filtered.filter(
                    (item) => item.hari === hari && parseJamSlots(item.jamKe).includes(slot),
                  );
                  const slotRange = jamRangesByHari.get(hari)?.[slot - 1] ?? '';
                  return (
                    <td
                      key={hari}
                      className="min-w-[120px] border-b border-r border-[var(--border-subtle)] p-1.5 align-top last:border-r-0 group-last:border-b-0"
                    >
                      {!seragamJam && slotRange ? (
                        <div className="mb-0.5 px-1 text-[9px] leading-none text-[var(--text-muted)]">
                          {slotRange}
                        </div>
                      ) : null}
                      <div className="flex min-h-[48px] flex-col gap-1">
                        {slotItems.map((item) => (
                          <div
                            key={item.id}
                            className={`flex w-full items-stretch overflow-hidden rounded-md border text-[11px] leading-tight ${kelasChipColor(item.kelas)}`}
                            title={`${item.kelas} • ${item.mapel} — ${item.jamKe}${item.keterangan ? ` — ${item.keterangan}` : ''}`}
                          >
                            <div className="calendar-chip min-w-0 flex-1 px-2 py-1 text-left">
                              <span className="block truncate font-semibold">{item.kelas}</span>
                              <span className="block truncate text-[10px] opacity-85">
                                {item.mapel}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}
