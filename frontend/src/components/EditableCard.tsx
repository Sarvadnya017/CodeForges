import type { LucideIcon } from 'lucide-react';
import { RotateCcw } from 'lucide-react';
import CopyButton from '@/components/CopyButton';

export default function EditableCard({
  icon: Icon,
  title,
  description,
  value,
  original,
  onChange,
  rows,
  copyLabel,
  accent,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  value: string;
  original: string;
  onChange: (next: string) => void;
  rows: number;
  copyLabel: string;
  accent: string;
}) {
  const edited = value !== original;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className={`h-1 w-full ${accent}`} />
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${accent}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-navy-900 sm:text-lg">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {edited && (
            <button
              type="button"
              onClick={() => onChange(original)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-navy-900"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          )}
          <CopyButton text={value} label={copyLabel} />
        </div>
      </div>
      <div className="px-5 pb-5 sm:px-6 sm:pb-6">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={rows}
          spellCheck={false}
          aria-label={title}
          className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 font-mono text-[13px] leading-relaxed text-slate-800 focus:border-blue-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-100"
        />
        <p className="mt-1.5 text-[11px] text-slate-400">
          Editable — changes are kept in this page and included when you copy.
        </p>
      </div>
    </section>
  );
}
