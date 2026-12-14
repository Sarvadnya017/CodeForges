import { useState } from 'react';
import { FileDown, FileText, Loader2 } from 'lucide-react';
import { exportDocx, exportPdf } from '@/lib/export';
import type { EditedTexts } from '@/lib/types';

export default function ExportBar({ texts }: { texts: EditedTexts }) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async (kind: 'pdf' | 'docx') => {
    setBusy(kind);
    setMessage(null);
    try {
      if (kind === 'docx') {
        await exportDocx(texts);
        setMessage({ ok: true, text: 'Word document downloaded.' });
      } else {
        const outcome = await exportPdf(texts);
        setMessage({
          ok: true,
          text:
            outcome === 'downloaded'
              ? 'PDF downloaded.'
              : 'Your text uses characters the PDF writer cannot draw, so the print window opened: choose “Save as PDF” there.',
        });
      }
    } catch {
      setMessage({ ok: false, text: 'Could not create the file. Please try again, or use the Copy buttons.' });
    } finally {
      setBusy(null);
    }
  };

  const btn =
    'inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition-colors hover:bg-slate-50 hover:border-slate-300 disabled:pointer-events-none disabled:opacity-60';

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => run('pdf')} disabled={busy !== null} className={btn}>
          {busy === 'pdf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />} Export PDF
        </button>
        <button type="button" onClick={() => run('docx')} disabled={busy !== null} className={btn}>
          {busy === 'docx' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />} Export Word
        </button>
      </div>
      {message && (
        <p role="status" className={`text-[11px] ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
