import { useMemo, useState } from 'react';
import { Lock, Unlock, Search, Edit3 } from 'lucide-react';
import { syncDevotionalToFirestore } from '../lib/firestoreSync';
import type { DevotionalAccessStatus, DevotionalEntry, MonthlyProgram } from '../types';

interface AdminPublishedTablePageProps {
  authHeaders: () => Promise<Record<string, string>>;
  programs: MonthlyProgram[];
  devotionals: DevotionalEntry[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onEditDevotional: (programId: string, dayNumber: number) => void;
}

export function AdminPublishedTablePage({
  authHeaders,
  programs,
  devotionals,
  onRefresh,
  onToast,
  onEditDevotional,
}: AdminPublishedTablePageProps) {
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DevotionalAccessStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const programMap = useMemo(() => {
    const map = new Map<string, MonthlyProgram>();
    for (const p of programs) map.set(p.id, p);
    return map;
  }, [programs]);

  const counts = useMemo(() => {
    const total = devotionals.length;
    const locked = devotionals.filter((d) => d.publishStatus === 'locked').length;
    const open = total - locked;
    const livePrograms = programs.filter((p) => p.status === 'published').length;
    return { total, open, locked, livePrograms };
  }, [devotionals, programs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...devotionals]
      .filter((d) => {
        if (programFilter !== 'all' && d.programId !== programFilter) return false;
        const isLocked = d.publishStatus === 'locked';
        if (statusFilter === 'open' && isLocked) return false;
        if (statusFilter === 'locked' && !isLocked) return false;
        if (!q) return true;
        const progTitle = programMap.get(d.programId)?.title || '';
        return (
          d.title.toLowerCase().includes(q) ||
          d.verseReference.toLowerCase().includes(q) ||
          progTitle.toLowerCase().includes(q) ||
          `day ${d.dayNumber}`.includes(q)
        );
      })
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.dayNumber - b.dayNumber;
      });
  }, [devotionals, programFilter, statusFilter, search, programMap]);

  const allFilteredSelected = filtered.length > 0 && filtered.every((d) => selectedIds.has(d.id));

  function toggleSelectAll() {
    if (allFilteredSelected) {
      const next = new Set(selectedIds);
      for (const d of filtered) next.delete(d.id);
      setSelectedIds(next);
    } else {
      const next = new Set(selectedIds);
      for (const d of filtered) next.add(d.id);
      setSelectedIds(next);
    }
  }

  function toggleSelectOne(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  }

  async function handleToggleSingle(entry: DevotionalEntry, nextStatus: DevotionalAccessStatus) {
    setBusyId(entry.id);
    try {
      const resp = await fetch(`/api/admin/devotionals/${entry.id}/publish-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ publishStatus: nextStatus }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        onToast(json.error || 'Could not update devotional access.');
        return;
      }
      await syncDevotionalToFirestore(json.devotional).catch(() => {});
      onToast(
        nextStatus === 'locked'
          ? `Day ${entry.dayNumber} set to Close (Future Lock).`
          : `Day ${entry.dayNumber} set to Open (Live).`,
      );
      await onRefresh();
    } catch {
      onToast('Network error while updating status.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkUpdate(ids: string[], nextStatus: DevotionalAccessStatus) {
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const resp = await fetch('/api/admin/devotionals/bulk-publish-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
        body: JSON.stringify({ ids, publishStatus: nextStatus }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        onToast(json.error || 'Bulk update failed.');
        return;
      }
      const updatedEntries: DevotionalEntry[] = Array.isArray(json.devotionals) ? json.devotionals : [];
      for (const entry of updatedEntries) {
        await syncDevotionalToFirestore(entry).catch(() => {});
      }
      setSelectedIds(new Set());
      onToast(
        nextStatus === 'locked'
          ? `Set ${updatedEntries.length} devotional(s) to Close (Future Lock).`
          : `Set ${updatedEntries.length} devotional(s) to Open (Live).`,
      );
      await onRefresh();
    } catch {
      onToast('Network error during bulk update.');
    } finally {
      setBulkBusy(false);
    }
  }

  const activeTargetIds = selectedIds.size > 0 ? Array.from(selectedIds) : filtered.map((d) => d.id);
  const bulkLabelSuffix = selectedIds.size > 0 ? `${selectedIds.size} Selected` : `All Shown (${filtered.length})`;

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
          <p className="text-xs text-slate-500">Total Devotionals</p>
          <p className="font-serif text-3xl font-semibold text-navy-900 mt-1 tabular-nums">{counts.total}</p>
        </div>
        <div className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
          <p className="text-xs text-slate-500">Open (Live)</p>
          <p className="font-serif text-3xl font-semibold text-emerald-700 mt-1 tabular-nums">{counts.open}</p>
        </div>
        <div className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
          <p className="text-xs text-slate-500">Close (Future Lock)</p>
          <p className="font-serif text-3xl font-semibold text-amber-700 mt-1 tabular-nums">{counts.locked}</p>
        </div>
        <div className="bg-white border border-beige-200 rounded-lg p-4 sm:p-5">
          <p className="text-xs text-slate-500">Published Programs</p>
          <p className="font-serif text-3xl font-semibold text-navy-900 mt-1 tabular-nums">{counts.livePrograms}</p>
        </div>
      </div>

      {/* Filters & Bulk Controls */}
      <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-beige-100 pb-4">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-navy-900">
              Published Devotionals Table
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Control every saved devotional across all monthly programs between <strong>Open (Live)</strong> and <strong>Close (Future Lock)</strong>.
            </p>
          </div>
          {filtered.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkUpdate(activeTargetIds, 'open')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-50"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Open {bulkLabelSuffix}</span>
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkUpdate(activeTargetIds, 'locked')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-amber-700 text-white text-xs font-medium hover:bg-amber-800 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock {bulkLabelSuffix}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, verse, program, or day…"
              className="w-full rounded-md border border-beige-200 bg-cream pl-9 pr-3 py-2 text-sm text-navy-900"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              aria-label="Filter by program"
              value={programFilter}
              onChange={(e) => {
                setProgramFilter(e.target.value);
                setSelectedIds(new Set());
              }}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
            >
              <option value="all">All Monthly Programs ({programs.length})</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.month}/{p.year}) — {p.status}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by publish access"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | DevotionalAccessStatus);
                setSelectedIds(new Set());
              }}
              className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open (Live)</option>
              <option value="locked">Close (Future Lock)</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="font-serif text-2xl text-navy-900">No devotionals match these filters</p>
            <p className="text-xs text-slate-500">Save entries in Monthly Programs or Bible Reading to manage their Live / Future Lock status here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-beige-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3 w-8">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all shown devotionals"
                      className="accent-navy-900 w-3.5 h-3.5"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-medium">Program</th>
                  <th className="py-2.5 px-3 font-medium">Day</th>
                  <th className="py-2.5 px-3 font-medium">Devotional Title &amp; Verse</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Language</th>
                  <th className="py-2.5 px-3 font-medium">Access Status</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-100">
                {filtered.map((entry) => {
                  const prog = programMap.get(entry.programId);
                  const isLocked = entry.publishStatus === 'locked';
                  const isChecked = selectedIds.has(entry.id);
                  const isBusy = busyId === entry.id || bulkBusy;

                  return (
                    <tr key={entry.id} className={`hover:bg-cream/60 ${isLocked ? 'bg-amber-50/25' : ''}`}>
                      <td className="py-3 pr-3 align-middle">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(entry.id)}
                          aria-label={`Select Day ${entry.dayNumber} ${entry.title}`}
                          className="accent-navy-900 w-3.5 h-3.5"
                        />
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <p className="text-xs font-medium text-navy-900 max-w-[180px] truncate">
                          {prog?.title || entry.programId}
                        </p>
                        <p className="text-[11px] text-slate-500 capitalize">
                          {prog ? `${prog.month}/${prog.year} · ${prog.status}` : '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-middle font-mono text-xs text-gold-600 tabular-nums whitespace-nowrap">
                        Day {entry.dayNumber}
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <p className="font-medium text-navy-900 text-sm max-w-[260px] truncate">{entry.title}</p>
                        <p className="text-[11px] text-slate-500 font-mono truncate max-w-[260px]">
                          {entry.verseReference}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-middle font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {entry.date}
                      </td>
                      <td className="py-3 px-3 align-middle text-xs text-slate-600 whitespace-nowrap">
                        {entry.language}
                      </td>
                      <td className="py-3 px-3 align-middle whitespace-nowrap">
                        {isLocked ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            <span>Close (Future Lock)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                            <span>Open (Live)</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleSingle(entry, isLocked ? 'open' : 'locked')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors disabled:opacity-50 ${
                              isLocked
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            }`}
                          >
                            {isLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            <span>{isLocked ? 'Open (Live)' : 'Close (Lock)'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditDevotional(entry.programId, entry.dayNumber)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-beige-200 text-xs text-navy-900 hover:bg-beige-100"
                            title="Edit in Monthly Programs"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
