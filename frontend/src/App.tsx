import { useCallback, useState } from 'react';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import Analyzer from '@/components/Analyzer';
import ResultsDashboard from '@/components/ResultsDashboard';
import { analyzeRequest } from '@/lib/api';
import type { AnalysisResult } from '@/lib/types';

export default function App() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [resultId, setResultId] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = useCallback(async (request: string) => {
    setIsLoading(true);
    setError(null);
    window.setTimeout(() => {
      document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);

    try {
      const analysis = await analyzeRequest({ request });
      setResult(analysis);
      setResultId((n) => n + 1);
      window.setTimeout(() => {
        document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } catch (err) {
      setResult(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while analyzing your brief. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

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
        <div id="results" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 mt-12 mb-24 scroll-mt-24">
          {result && <ResultsDashboard key={resultId} result={result} />}
          {!result && !isLoading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/50 p-10 text-center">
              <p className="text-sm text-slate-500">
                Results will appear here after a successful analysis.
              </p>
            </div>
          )}
        </div>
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
