import { useMemo, useState } from 'react';
import { GitCompare, History, Lock, Trash2 } from 'lucide-react';
import { diffLines } from '@/lib/history';
import type { SavedBrief, SavedVersion } from '@/lib/types';

interface Props {
  storageAvailable: boolean;
  enabled: boolean;
  briefs: SavedBrief[];
  onToggle: (on: boolean) => void;
  onOpen: (briefId: string, version: SavedVersion) => void;
  onDeleteVersion: (briefId: string, versionId: string) => void;
  onDeleteBrief: (briefId: string) => void;
  onDeleteAll: () => void;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function HistoryPanel({ storageAvailable, enabled, briefs, onToggle, onOpen, onDeleteVersion, onDeleteBrief, onDeleteAll }: Props) {
  const [picked, setPicked] = useState<{ briefId: string; ids: string[] } | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  const togglePick = (briefId: string, versionId: string) =>
    setPicked((p) => {
      if (!p || p.briefId !== briefId) return { briefId, ids: [versionId] };
      if (p.ids.includes(versionId)) return { briefId, ids: p.ids.filter((x) => x !== versionId) };
      return { briefId, ids: [...p.ids, versionId].slice(-2) };
    });

  const comparison = useMemo(() => {
    if (!picked || picked.ids.length !== 2) return null;
    const brief = briefs.find((b) => b.id === picked.briefId);
    if (!brief) return null;
    const versions = picked.ids
      .map((id) => brief.versions.find((v) => v.id === id))
      .filter((v): v is SavedVersion => !!v)
      .sort((a, b) => a.savedAt.localeCompare(b.savedAt));
    if (versions.length !== 2) return null;
    const [older, newer] = versions;
    return { older, newer, lines: diffLines(older.texts.brief, newer.texts.brief) };
  }, [picked, briefs]);

  return (
    <section id="history" className="mx-auto mb-24 max-w-6xl scroll-mt-24 px-4 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1 w-full bg-slate-700" />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-700 text-white">
                <History className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-navy-900 sm:text-lg">Saved briefs</h3>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
                  <Lock className="mr-1 inline h-3 w-3" />
                  Off by default. When you turn it on, briefs are saved only in this browser on this device. They are
                  never sent to our server or shared. You can delete one version, one brief or everything at any time.
                </p>
              </div>
            </div>

            {storageAvailable ? (
              <label className="inline-flex cursor-pointer items-center gap-3 text-sm font-medium text-navy-900">
                <span>{enabled ? 'Saving is on' : 'Saving is off'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label="Save briefs on this device"
                  onClick={() => onToggle(!enabled)}
                  className={`relative h-6 w-11 rounded-full transition-colors ${enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </label>
            ) : (
              <p className="max-w-xs rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                This browser blocks local storage (private mode?), so saving is not available. Use Export to keep your work.
              </p>
            )}
          </div>

          {storageAvailable && !enabled && briefs.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">Nothing is stored. Turn saving on to keep versions of your briefs.</p>
          )}
          {storageAvailable && !enabled && briefs.length > 0 && (
            <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Saving is off, so nothing new is stored. Earlier saved briefs are still on this device until you delete them.
            </p>
          )}
          {enabled && briefs.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">No saved briefs yet. Use “Save this version” above the results.</p>
          )}

          {briefs.length > 0 && (
            <div className="mt-5 space-y-4">
              {briefs.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-navy-900">{b.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {b.versions.length} version{b.versions.length === 1 ? '' : 's'} · last saved {fmt(b.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteBrief(b.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3 w-3" /> Delete brief
                    </button>
                  </div>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {[...b.versions].reverse().map((v) => {
                      const isPicked = picked?.briefId === b.id && picked.ids.includes(v.id);
                      return (
                        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                          <span className="text-slate-700">
                            {v.label} <span className="text-xs text-slate-400">· {fmt(v.savedAt)} · {v.result.counts.confirmed} confirmed, {v.result.counts.unclear + v.result.counts.missing} open</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => togglePick(b.id, v.id)}
                              aria-pressed={isPicked}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${isPicked ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
                            >
                              <GitCompare className="h-3 w-3" /> {isPicked ? 'Selected' : 'Compare'}
                            </button>
                            <button type="button" onClick={() => onOpen(b.id, v)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-navy-900 hover:bg-slate-50">
                              Open
                            </button>
                            <button type="button" onClick={() => onDeleteVersion(b.id, v.id)} aria-label={`Delete ${v.label}`} className="rounded-lg border border-slate-200 p-1 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {picked?.briefId === b.id && picked.ids.length === 1 && (
                    <p className="mt-2 text-xs text-slate-500">Select one more version of this brief to compare.</p>
                  )}
                </div>
              ))}

              {comparison && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                  <p className="text-sm font-semibold text-navy-900">
                    Comparing {comparison.older.label} → {comparison.newer.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Confirmed {comparison.older.result.counts.confirmed} → {comparison.newer.result.counts.confirmed} · Open{' '}
                    {comparison.older.result.counts.unclear + comparison.older.result.counts.missing} →{' '}
                    {comparison.newer.result.counts.unclear + comparison.newer.result.counts.missing}
                  </p>
                  <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-[12px] leading-relaxed">
                    {comparison.lines.map((l, i) => (
                      <span
                        key={i}
                        className={`block ${l.type === 'add' ? 'bg-emerald-100 text-emerald-900' : l.type === 'del' ? 'bg-rose-100 text-rose-900 line-through' : 'text-slate-600'}`}
                      >
                        {l.type === 'add' ? '+ ' : l.type === 'del' ? '− ' : '  '}
                        {l.text || ' '}
                      </span>
                    ))}
                  </pre>
                  {comparison.lines.every((l) => l.type === 'same') && <p className="mt-2 text-xs text-slate-500">No differences in the draft brief.</p>}
                </div>
              )}

              <div className="flex justify-end">
                {confirmAll ? (
                  <span className="inline-flex items-center gap-2 text-xs text-red-700">
                    Delete every saved brief from this device?
                    <button type="button" onClick={() => { onDeleteAll(); setConfirmAll(false); setPicked(null); }} className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-500">
                      Yes, delete all
                    </button>
                    <button type="button" onClick={() => setConfirmAll(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-600 hover:bg-slate-50">
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmAll(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50">
                    <Trash2 className="h-3.5 w-3.5" /> Delete all saved briefs
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
