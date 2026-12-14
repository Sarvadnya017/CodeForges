import { API_ENDPOINTS } from '@/config.js';
import type {
  AnalysisRequest,
  AnalysisResult,
  ApiError,
  ClientQuestion,
  Deliverable,
  ChangeKind,
  ItemLabel,
  Priority,
  ReplyChange,
  ReplyRequest,
  ReviewItem,
  VagueTerm,
} from '@/lib/types';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

function parseItems(value: unknown): ReviewItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObj).flatMap((raw) => {
    const label = str(raw.label) as ItemLabel;
    const point = str(raw.point).trim();
    if (!['confirmed', 'unclear', 'missing'].includes(label) || !point) return [];
    const source = raw.source === 'reply' ? ('reply' as const) : ('request' as const);
    const round = typeof raw.round === 'number' ? raw.round : 0;
    return [{ label, point, category: str(raw.category) || 'other', quote: str(raw.quote), note: str(raw.note), source, round }];
  });
}

function parseVague(value: unknown): VagueTerm[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObj)
    .map((raw) => ({ term: str(raw.term), reason: str(raw.reason) }))
    .filter((t) => t.term);
}

function parseDeliverables(value: unknown): Deliverable[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObj)
    .map((raw) => ({
      title: str(raw.title).trim(),
      status: raw.status === 'confirmed' ? ('confirmed' as const) : ('to_be_confirmed' as const),
      quote: str(raw.quote),
    }))
    .filter((d) => d.title);
}

function parseQuestions(value: unknown): ClientQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObj)
    .map((raw) => {
      const p = str(raw.priority) as Priority;
      return {
        question: str(raw.question).trim(),
        priority: (['high', 'medium', 'low'].includes(p) ? p : 'medium') as Priority,
      };
    })
    .filter((q) => q.question);
}

function parseChanges(value: unknown): ReplyChange[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isObj).flatMap((raw) => {
    const kind = str(raw.kind) as ChangeKind;
    const from = str(raw.from_label) as ItemLabel;
    if (!['resolved', 'new', 'still_open'].includes(kind) || !str(raw.point)) return [];
    return [{ kind, point: str(raw.point), quote: str(raw.quote), from_label: ['confirmed', 'unclear', 'missing'].includes(from) ? from : 'unclear' }];
  });
}

function parseResult(data: Record<string, unknown>, fallbackRequest: string): AnalysisResult {
  const items = parseItems(data.items);
  const count = (label: ItemLabel) => items.filter((i) => i.label === label).length;
  return {
    success: true,
    original_request: str(data.original_request) || fallbackRequest,
    summary: str(data.summary).trim(),
    items,
    vague_terms: parseVague(data.vague_terms),
    deliverables: parseDeliverables(data.deliverables),
    questions: parseQuestions(data.questions),
    brief_text: str(data.brief_text),
    counts: { confirmed: count('confirmed'), unclear: count('unclear'), missing: count('missing') },
    replies: Array.isArray(data.replies) ? data.replies.filter((r): r is string => typeof r === 'string') : [],
    changes: parseChanges(data.changes),
  };
}

/** POST JSON to the backend with a 2 minute timeout and friendly errors. */
async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
  let response: Response;

  // Never leave the user waiting forever: give up after 2 minutes.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'AbortError';
    const error: ApiError = {
      message: timedOut
        ? 'The request took too long. The AI service may be busy — please try again in a minute.'
        : 'Could not reach the BriefReady server. Check your internet connection (the server may be waking up — wait 30 seconds and try again).',
      kind: 'network',
    };
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const data = isObj(payload) ? payload : null;

  if (!response.ok || !data || !data.success) {
    const serverMessage = data && typeof data.error === 'string' ? data.error.trim() : '';
    const error: ApiError = {
      message:
        serverMessage ||
        `The BriefReady server returned an unexpected response (status ${response.status}). Please try again.`,
      kind: response.ok ? 'invalid' : 'server',
    };
    throw error;
  }
  return data;
}

export async function analyzeRequest(input: AnalysisRequest): Promise<AnalysisResult> {
  const data = await postJson(API_ENDPOINTS.generate, input);
  return parseResult(data, input.request);
}

/** Round 3: send the client's reply; the server re-reviews it and returns the updated analysis. */
export async function submitReply(input: ReplyRequest): Promise<AnalysisResult> {
  const { result } = input;
  const data = await postJson(API_ENDPOINTS.reply, {
    request: input.request,
    reply: input.reply,
    replies: input.replies,
    items: result.items,
    deliverables: result.deliverables,
    vague_terms: result.vague_terms,
    summary: result.summary,
  });
  return parseResult(data, input.request);
}
