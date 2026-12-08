import { useState } from 'react';
import { CircleCheck, FileText, HelpCircle, ListChecks } from 'lucide-react';
import ReviewPanel from '@/components/ReviewPanel';
import EditableCard from '@/components/EditableCard';
import CopyButton from '@/components/CopyButton';
import type { AnalysisResult } from '@/lib/types';
import { buildReportText, checklistToText, questionsToText } from '@/lib/utils';

export default function ResultsDashboard({ result }: { result: AnalysisResult }) {
  const originalBrief = result.brief_text;
  const originalChecklist = checklistToText(result.deliverables);
  const originalQuestions = questionsToText(result.questions);

  const [brief, setBrief] = useState(originalBrief);
  const [checklist, setChecklist] = useState(originalChecklist);
  const [questions, setQuestions] = useState(originalQuestions);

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
        <CopyButton text={fullReport} label="Copy everything" />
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
    </div>
  );
}
