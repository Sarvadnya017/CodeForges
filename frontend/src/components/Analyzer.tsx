import { useEffect, useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, RotateCcw, Sparkles, Wand2 } from 'lucide-react';

const MAX_CHARS = 10000;

const PLACEHOLDER =
  'Paste your client project brief here...\n\nExample: We need a website for our bakery with online ordering, a gallery of our cakes, and a contact form. Budget is around $2,000 and we want it live before the holidays.';

export default function Analyzer({
  onAnalyze,
  isLoading,
  error,
  hasResult,
}: {
  onAnalyze: (request: string) => void;
  isLoading: boolean;
  error: string | null;
  hasResult: boolean;
}) {
  const [value, setValue] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isLoading && error) {
      textareaRef.current?.focus();
    }
  }, [isLoading, error]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setValidationMessage('Please enter or paste a project brief before analyzing.');
      textareaRef.current?.focus();
      return;
    }
    setValidationMessage(null);
    onAnalyze(trimmed);
  };

  const handleReset = () => {
    setValue('');
    setValidationMessage(null);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const charsLeft = MAX_CHARS - value.length;

  return (
    <section id="analyzer" className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 -mt-8 sm:-mt-12 z-10 scroll-mt-24">
      <div className="rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-navy-900/10 overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/80 px-6 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-800 text-white">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-navy-900">Project Brief Analyzer</h2>
              <p className="text-xs text-slate-500">
                Paste the raw client request below — no formatting needed
              </p>
            </div>
          </div>
          {hasResult && !isLoading && (
            <button
              type="button"
              onClick={handleReset}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-navy-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New brief
            </button>
          )}
        </div>

        <div className="p-6 sm:p-8">
          <label htmlFor="brief-input" className="sr-only">
            Client project requirements
          </label>
          <textarea
            id="brief-input"
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value.slice(0, MAX_CHARS));
              if (validationMessage) setValidationMessage(null);
            }}
            placeholder={PLACEHOLDER}
            rows={9}
            disabled={isLoading}
            spellCheck={false}
            className={`w-full resize-y rounded-2xl border bg-slate-50/60 px-4 py-3.5 text-sm leading-relaxed text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed ${
              validationMessage
                ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
                : 'border-slate-200 focus:border-blue-400 focus:ring-blue-100 focus:bg-white'
            }`}
          />

          <div className="mt-2 flex items-center justify-between text-xs">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                validationMessage ? 'text-red-600' : 'text-transparent'
              }`}
              role={validationMessage ? 'alert' : undefined}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {validationMessage ?? ''}
            </span>
            <span className={charsLeft < 0 ? 'text-red-600' : 'text-slate-400'}>
              {charsLeft.toLocaleString()} characters left
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 animate-fade-up"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-400 sm:max-w-[55%]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-500" />
              Your brief is analyzed live by the BriefReady AI service.
            </p>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition-all duration-200 hover:bg-blue-500 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-blue-600/30 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Analyzing your brief...
                </>
              ) : (
                <>
                  <Wand2 className="h-5 w-5" />
                  {hasResult ? 'Re-analyze brief' : 'Analyze brief'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
