import { CircleAlert, CircleCheck, CircleHelp, FileText, Quote } from 'lucide-react';
import type { AnalysisResult, ItemLabel } from '@/lib/types';
import { buildSegments, type MarkKind } from '@/lib/utils';

const BADGE: Record<ItemLabel, { label: string; cls: string; icon: typeof CircleCheck }> = {
  confirmed: { label: 'Confirmed', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: CircleCheck },
  unclear: { label: 'Unclear', cls: 'bg-amber-100 text-amber-700 border-amber-200', icon: CircleAlert },
  missing: { label: 'Missing', cls: 'bg-rose-100 text-rose-700 border-rose-200', icon: CircleHelp },
};

const MARK_CLASS: Record<MarkKind, string> = {
  confirmed: 'bg-emerald-200/70 text-emerald-900',
  unclear: 'bg-amber-200/80 text-amber-900',
  vague: 'bg-rose-200/80 text-rose-900 underline decoration-wavy decoration-rose-500',
};

export default function ReviewPanel({ result }: { result: AnalysisResult }) {
  const marks: { text: string; kind: MarkKind }[] = [
    ...result.vague_terms.map((t) => ({ text: t.term, kind: 'vague' as const })),
    ...result.items
      .filter((i) => i.quote)
      .map((i) => ({ text: i.quote, kind: i.label === 'confirmed' ? ('confirmed' as const) : ('unclear' as const) })),
  ];
  const segments = buildSegments(result.original_request, marks);
  const order: ItemLabel[] = ['confirmed', 'unclear', 'missing'];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-navy-900 sm:text-lg">Request Review</h3>
          <p className="text-xs text-slate-500">
            {result.counts.confirmed} confirmed · {result.counts.unclear} unclear · {result.counts.missing} missing
          </p>
        </div>
      </div>

      <div className="grid gap-0 lg:grid-cols-2">
        {/* Original request, with highlighted evidence */}
        <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-navy-900">
            <FileText className="h-4 w-4" /> Original request
          </div>
          <p className="whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-700">
            {segments.map((s, i) =>
              s.kind ? (
                <mark key={i} className={`rounded px-0.5 ${MARK_CLASS[s.kind]}`}>
                  {s.text}
                </mark>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-emerald-300" /> Confirmed</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-amber-300" /> Unclear</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-rose-300" /> Vague term</span>
          </div>
          {result.vague_terms.length > 0 && (
            <div className="mt-4 rounded-xl border border-rose-100 bg-rose-50/60 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-700">Vague terms flagged</p>
              <ul className="space-y-1.5 text-sm text-slate-700">
                {result.vague_terms.map((t) => (
                  <li key={t.term}>
                    <span className="font-semibold text-rose-700">“{t.term}”</span>
                    {t.reason ? ` — ${t.reason}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Labelled points */}
        <div className="space-y-5 p-5">
          {order.map((label) => {
            const group = result.items.filter((i) => i.label === label);
            if (group.length === 0) return null;
            const b = BADGE[label];
            const Icon = b.icon;
            return (
              <div key={label}>
                <span className={`mb-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${b.cls}`}>
                  <Icon className="h-3.5 w-3.5" /> {b.label} ({group.length})
                </span>
                <ul className="space-y-2">
                  {group.map((item, idx) => (
                    <li key={`${label}-${idx}`} className="rounded-xl border border-slate-100 bg-white px-4 py-3 text-sm shadow-sm">
                      <p className="leading-relaxed text-slate-800">{item.point}</p>
                      {item.quote && (
                        <p className="mt-1.5 flex items-start gap-1.5 text-xs italic text-slate-500">
                          <Quote className="mt-0.5 h-3 w-3 shrink-0" />“{item.quote}”
                          {item.source === 'reply' && item.round ? (
                            <span className="ml-1 not-italic rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              client reply {item.round}
                            </span>
                          ) : null}
                        </p>
                      )}
                      {item.note && <p className="mt-1 text-xs text-slate-500">{item.note}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
