import { useState } from 'react';
import { AlertCircle, ArrowRight, CircleCheck, CircleDashed, Loader2, MessageSquareReply, Plus } from 'lucide-react';
import type { AnalysisResult, ReplyChange } from '@/lib/types';

const MAX_CHARS = 10000;
const MAX_REPLIES = 5;

const KIND: Record<ReplyChange['kind'], { title: string; icon: typeof CircleCheck; cls: string }> = {
  resolved: { title: 'Now confirmed', icon: CircleCheck, cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-800' },
  new: { title: 'New from the reply', icon: Plus, cls: 'border-blue-200 bg-blue-50/70 text-blue-800' },
  still_open: { title: 'Still open', icon: CircleDashed, cls: 'border-amber-200 bg-amber-50/70 text-amber-800' },
};

export default function ReplyLoop({
  result,
  onReply,
  isReplying,
  error,
  hasEdits,
}: {
  result: AnalysisResult;
  onReply: (reply: string) => void;
  isReplying: boolean;
  error: string | null;
  hasEdits: boolean;
}) {
  const [value, setValue] = useState('');
  const [validation, setValidation] = useState<string | null>(null);
  const replyCount = result.replies.length;
  const limitReached = replyCount >= MAX_REPLIES;
  const openCount = result.counts.unclear + result.counts.missing;

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setValidation('Paste the client’s reply first.');
      return;
    }
    setValidation(null);
    onReply(trimmed);
  };

  const groups = (['resolved', 'new', 'still_open'] as const)
    .map((kind) => ({ kind, items: result.changes.filter((c) => c.kind === kind) }))
    .filter((g) => g.items.length > 0);

  return (
    <section id="reply-loop" className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="h-1 w-full bg-emerald-500" />
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
            <MessageSquareReply className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-navy-900 sm:text-lg">Client Reply</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              The client answered your questions? Paste their reply. BriefReady checks it against the original request,
              moves answered points to Confirmed (with a quote from the reply) and shows exactly what changed.
              {replyCount > 0 && ` Replies added so far: ${replyCount}.`}
            </p>
          </div>
        </div>

        {result.changes.length > 0 && (
          <div className="mt-5 space-y-3" aria-live="polite">
            <p className="text-sm font-semibold text-navy-900">What changed after the latest reply</p>
            {groups.map(({ kind, items }) => {
              const k = KIND[kind];
              const Icon = k.icon;
              return (
                <div key={kind} className={`rounded-xl border p-4 ${k.cls}`}>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                    <Icon className="h-3.5 w-3.5" /> {k.title} ({items.length})
                  </p>
                  <ul className="space-y-2 text-sm text-slate-800">
                    {items.map((c, i) => (
                      <li key={i}>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {kind === 'resolved' && (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              {c.from_label} <ArrowRight className="h-3 w-3" /> confirmed
                            </span>
                          )}
                          <span>{c.point}</span>
                        </span>
                        {c.quote && <span className="mt-0.5 block text-xs italic text-slate-500">Client wrote: “{c.quote}”</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {limitReached ? (
          <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            You have added the maximum of {MAX_REPLIES} client replies to this brief. Start a new brief to continue.
          </p>
        ) : (
          <div className="mt-5">
            <label htmlFor="reply-input" className="mb-1.5 block text-sm font-medium text-navy-900">
              {replyCount === 0 ? 'Paste the client’s reply' : 'Paste another reply'}
              {openCount > 0 && <span className="ml-2 text-xs font-normal text-slate-500">{openCount} point{openCount === 1 ? '' : 's'} still open</span>}
            </label>
            <textarea
              id="reply-input"
              value={value}
              onChange={(e) => {
                setValue(e.target.value.slice(0, MAX_CHARS));
                if (validation) setValidation(null);
              }}
              rows={6}
              disabled={isReplying}
              spellCheck={false}
              placeholder="Paste what the client wrote back..."
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm leading-relaxed text-navy-900 placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-100 disabled:opacity-60"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-400">{(MAX_CHARS - value.length).toLocaleString()} characters left</span>
            </div>

            {(validation || error) && (
              <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{validation || error}</span>
              </div>
            )}

            {hasEdits && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                You have edited the brief, checklist or questions. Updating rebuilds them from the new review, so copy or
                export your edits first if you want to keep them.
              </p>
            )}

            <button
              type="button"
              onClick={submit}
              disabled={isReplying}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 transition-all hover:bg-emerald-500 disabled:pointer-events-none disabled:opacity-60"
            >
              {isReplying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Reviewing the reply...
                </>
              ) : (
                <>
                  <MessageSquareReply className="h-4 w-4" /> Review reply and update brief
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
