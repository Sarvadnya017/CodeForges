import { API_ENDPOINTS } from '@/config.js';
import type {
  AnalysisRequest,
  AnalysisResult,
  ApiError,
  ClientQuestion,
  Deliverable,
  ItemLabel,
  Priority,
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
    return [{ label, point, category: str(raw.category) || 'other', quote: str(raw.quote), note: str(raw.note) }];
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

export async function analyzeRequest(input: AnalysisRequest): Promise<AnalysisResult> {
  let response: Response;

  // Never leave the user waiting forever: give up after 2 minutes.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    response = await fetch(API_ENDPOINTS.generate, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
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

  const items = parseItems(data.items);
  const count = (label: ItemLabel) => items.filter((i) => i.label === label).length;

  return {
    success: true,
    original_request: str(data.original_request) || input.request,
    summary: str(data.summary).trim(),
    items,
    vague_terms: parseVague(data.vague_terms),
    deliverables: parseDeliverables(data.deliverables),
    questions: parseQuestions(data.questions),
    brief_text: str(data.brief_text),
    counts: { confirmed: count('confirmed'), unclear: count('unclear'), missing: count('missing') },
  };
}
