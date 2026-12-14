import { useCallback, useEffect, useMemo, useState } from 'react';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import Analyzer from '@/components/Analyzer';
import ResultsDashboard from '@/components/ResultsDashboard';
import HistoryPanel from '@/components/HistoryPanel';
import { analyzeRequest, submitReply } from '@/lib/api';
import {
  deleteAll,
  deleteBrief,
  deleteVersion,
  getStorage,
  isSavingEnabled,
  loadAll,
  saveVersion,
  setSavingEnabled,
} from '@/lib/history';
import type { AnalysisResult, EditedTexts, SavedBrief, SavedVersion } from '@/lib/types';

const scrollTo = (id: string, delay = 150) =>
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), delay);

const messageOf = (err: unknown, fallback: string) =>
  err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string'
    ? (err as { message: string }).message
    : fallback;

export default function App() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [resultId, setResultId] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Round 3: client-reply loop
  const [isReplying, setIsReplying] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // Round 3: saved history (opt-in, stored only in this browser)
  const storage = useMemo(() => getStorage(), []);
  const [savingEnabled, setSavingOn] = useState(() => isSavingEnabled(storage));
  const [briefs, setBriefs] = useState<SavedBrief[]>(() => loadAll(storage));
  const [currentBriefId, setCurrentBriefId] = useState<string | null>(null);
  const [restoredTexts, setRestoredTexts] = useState<EditedTexts | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setSaveNotice(null);
  }, [resultId]);

  const handleAnalyze = useCallback(async (request: string) => {
    setIsLoading(true);
    setError(null);
    scrollTo('analyzer', 0);

    try {
      const analysis = await analyzeRequest({ request });
      setResult(analysis);
      setCurrentBriefId(null); // a new request starts a new saved brief
      setRestoredTexts(null);
      setReplyError(null);
      setResultId((n) => n + 1);
      scrollTo('results');
    } catch (err) {
      setResult(null);
      setError(messageOf(err, 'Something went wrong while analyzing your brief. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleReply = useCallback(
    async (reply: string) => {
      if (!result) return;
      setIsReplying(true);
      setReplyError(null);
      try {
        const updated = await submitReply({
          request: result.original_request,
          reply,
          replies: result.replies,
          result,
        });
        setResult(updated);
        setRestoredTexts(null);
        setResultId((n) => n + 1);
        scrollTo('reply-loop', 250);
      } catch (err) {
        // keep the current analysis on screen; only the reply step failed
        setReplyError(messageOf(err, 'Could not review the reply. Please try again.'));
      } finally {
        setIsReplying(false);
      }
    },
    [result],
  );

  const handleToggleSaving = (on: boolean) => {
    if (setSavingEnabled(storage, on)) setSavingOn(on);
  };

  const handleSave = (texts: EditedTexts) => {
    if (!result) return;
    const outcome = saveVersion(storage, { briefId: currentBriefId, result, texts });
    if (outcome.ok) setCurrentBriefId(outcome.briefId);
    setBriefs(loadAll(storage));
    setSaveNotice({ ok: outcome.ok, text: outcome.message });
  };

  const handleOpen = (briefId: string, version: SavedVersion) => {
    setResult(version.result);
    setRestoredTexts(version.texts);
    setCurrentBriefId(briefId);
    setError(null);
    setReplyError(null);
    setResultId((n) => n + 1);
    scrollTo('results');
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans antialiased">
      <Navbar />
      <main>
        <Hero />
        <Analyzer
          onAnalyze={handleAnalyze}
          isLoading={isLoading}
          error={error}
          hasResult={result !== null}
        />
        <div id="results" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-12 mb-12 scroll-mt-24">
          {result && (
            <ResultsDashboard
              key={resultId}
              result={result}
              initialTexts={restoredTexts}
              onReply={handleReply}
              isReplying={isReplying}
              replyError={replyError}
              savingEnabled={savingEnabled}
              onSave={handleSave}
              saveNotice={saveNotice}
            />
          )}
          {!result && !isLoading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-10 text-center">
              <p className="text-sm text-slate-500">
                Results will appear here after a successful analysis.
              </p>
            </div>
          )}
        </div>

        <HistoryPanel
          storageAvailable={storage !== null}
          enabled={savingEnabled}
          briefs={briefs}
          onToggle={handleToggleSaving}
          onOpen={handleOpen}
          onDeleteVersion={(b, v) => setBriefs(deleteVersion(storage, b, v))}
          onDeleteBrief={(b) => setBriefs(deleteBrief(storage, b))}
          onDeleteAll={() => {
            deleteAll(storage);
            setBriefs([]);
            setCurrentBriefId(null);
          }}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-sm text-slate-500">
            <span className="font-semibold text-navy-900">BriefReady</span> — AI-Powered Project
            Requirement Clarification
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Never start a project on an assumption.
          </p>
        </div>
      </footer>
    </div>
  );
}
