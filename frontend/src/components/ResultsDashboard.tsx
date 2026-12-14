import { useState } from 'react';
import { CircleCheck, FileText, HelpCircle, ListChecks, Save } from 'lucide-react';
import ReviewPanel from '@/components/ReviewPanel';
import EditableCard from '@/components/EditableCard';
import CopyButton from '@/components/CopyButton';
import ExportBar from '@/components/ExportBar';
import ReplyLoop from '@/components/ReplyLoop';
import type { AnalysisResult, EditedTexts } from '@/lib/types';
import { buildReportText, checklistToText, questionsToText } from '@/lib/utils';

interface DashboardProps {
  result: AnalysisResult;
  /** texts restored from a saved version (edited brief/checklist/questions) */
  initialTexts?: EditedTexts | null;
  onReply: (reply: string) => void;
  isReplying: boolean;
  replyError: string | null;
  savingEnabled: boolean;
  onSave: (texts: EditedTexts) => void;
  saveNotice: { ok: boolean; text: string } | null;
}

export default function ResultsDashboard({
  result,
  initialTexts,
  onReply,
  isReplying,
  replyError,
  savingEnabled,
  onSave,
  saveNotice,
}: DashboardProps) {
  const originalBrief = result.brief_text;
  const originalChecklist = checklistToText(result.deliverables);
  const originalQuestions = questionsToText(result.questions);

  const [brief, setBrief] = useState(initialTexts?.brief ?? originalBrief);
  const [checklist, setChecklist] = useState(initialTexts?.checklist ?? originalChecklist);
  const [questions, setQuestions] = useState(initialTexts?.questions ?? originalQuestions);
  const hasEdits = brief !== originalBrief || checklist !== originalChecklist || questions !== originalQuestions;
  const texts: EditedTexts = { brief, checklist, questions };

  const fullReport = buildReportText({ brief, checklist, questions });

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CircleCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-navy-900 sm:text-lg">Analysis Results</h2>
            <p className="text-xs text-slate-500">
              Review the request, then edit the brief, checklist and questions before copying.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={fullReport} label="Copy everything" />
            {savingEnabled && (
              <button
                type="button"
                onClick={() => onSave(texts)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Save className="h-3.5 w-3.5" /> Save this version
              </button>
            )}
          </div>
          <ExportBar texts={texts} />
          {!savingEnabled && (
            <p className="text-[11px] text-slate-400">Nothing is stored. To keep versions, turn on “Saved briefs” below.</p>
          )}
          {saveNotice && (
            <p role="status" className={`text-[11px] ${saveNotice.ok ? 'text-emerald-700' : 'text-red-600'}`}>
              {saveNotice.text}
            </p>
          )}
        </div>
      </div>

      {result.summary && (
        <p className="rounded-2xl border border-blue-100 bg-blue-50/60 px-5 py-4 text-sm leading-relaxed text-slate-700">
          <span className="font-semibold text-navy-900">What the client asked for: </span>
          {result.summary}
        </p>
      )}

      <ReviewPanel result={result} />

      <EditableCard
        icon={FileText}
        title="Draft Brief"
        description="Built only from confirmed details. Anything unresolved says “To be confirmed”. Edit freely."
        value={brief}
        original={originalBrief}
        onChange={setBrief}
        rows={16}
        copyLabel="Copy brief"
        accent="bg-navy-800"
      />

      <EditableCard
        icon={ListChecks}
        title="Deliverables Checklist"
        description="Only deliverables the client mentioned. Items not backed by the request are marked “To be confirmed”."
        value={checklist}
        original={originalChecklist}
        onChange={setChecklist}
        rows={Math.max(4, result.deliverables.length + 1)}
        copyLabel="Copy checklist"
        accent="bg-blue-600"
      />

      <EditableCard
        icon={HelpCircle}
        title="Questions for the Client"
        description="Most important first. Edit the wording, then copy and send."
        value={questions}
        original={originalQuestions}
        onChange={setQuestions}
        rows={Math.max(5, result.questions.length + 1)}
        copyLabel="Copy questions"
        accent="bg-amber-500"
      />

      <ReplyLoop result={result} onReply={onReply} isReplying={isReplying} error={replyError} hasEdits={hasEdits} />
    </div>
  );
}
