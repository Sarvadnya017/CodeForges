import type { ClientQuestion, Deliverable } from '@/lib/types';

export function formatDate(date: Date): string {
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

export function checklistToText(items: Deliverable[]): string {
  return items
    .map((d) => `[ ] ${d.title}${d.status === 'confirmed' ? '' : ' (To be confirmed)'}`)
    .join('\n');
}

export function questionsToText(items: ClientQuestion[]): string {
  return items
    .map((q, i) => `${i + 1}. [${q.priority.toUpperCase()}] ${q.question}`)
    .join('\n');
}

export function buildReportText(parts: { brief: string; checklist: string; questions: string }): string {
  return [
    parts.brief.trim(),
    '',
    'DELIVERABLES CHECKLIST',
    parts.checklist.trim() || '- To be confirmed',
    '',
    'QUESTIONS FOR THE CLIENT (most important first)',
    parts.questions.trim() || '- None',
  ].join('\n');
}

export type MarkKind = 'confirmed' | 'unclear' | 'vague';
export interface Segment {
  text: string;
  kind: MarkKind | null;
}

/** Split the original request into plain and highlighted segments (first match of each phrase). */
export function buildSegments(text: string, marks: { text: string; kind: MarkKind }[]): Segment[] {
  const ranges: { start: number; end: number; kind: MarkKind }[] = [];
  for (const mark of marks) {
    if (!mark.text) continue;
    const start = text.indexOf(mark.text);
    if (start >= 0) ranges.push({ start, end: start + mark.text.length, kind: mark.kind });
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const kept: typeof ranges = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      kept.push(r);
      cursor = r.end;
    }
  }

  const segments: Segment[] = [];
  let pos = 0;
  for (const r of kept) {
    if (r.start > pos) segments.push({ text: text.slice(pos, r.start), kind: null });
    segments.push({ text: text.slice(r.start, r.end), kind: r.kind });
    pos = r.end;
  }
  if (pos < text.length) segments.push({ text: text.slice(pos), kind: null });
  return segments;
}
