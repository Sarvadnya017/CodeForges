export interface AnalysisRequest {
  request: string;
}

export type ItemLabel = 'confirmed' | 'unclear' | 'missing';
export type Priority = 'high' | 'medium' | 'low';

export interface ReviewItem {
  label: ItemLabel;
  category: string;
  point: string;
  quote: string;
  note: string;
  /** where the evidence came from: the first request or a later client reply */
  source?: 'request' | 'reply';
  /** which client reply (1, 2, ...) when source is 'reply' */
  round?: number;
}

export interface VagueTerm {
  term: string;
  reason: string;
}

export interface Deliverable {
  title: string;
  status: 'confirmed' | 'to_be_confirmed';
  quote: string;
}

export interface ClientQuestion {
  question: string;
  priority: Priority;
}

export interface AnalysisResult {
  success: boolean;
  original_request: string;
  summary: string;
  items: ReviewItem[];
  vague_terms: VagueTerm[];
  deliverables: Deliverable[];
  questions: ClientQuestion[];
  brief_text: string;
  counts: Record<ItemLabel, number>;
  /** client replies added so far (Round 3) */
  replies: string[];
  /** what the latest reply changed (Round 3) */
  changes: ReplyChange[];
}

export interface ApiError {
  message: string;
  kind: 'network' | 'server' | 'invalid';
}

// ---- Round 3: client-reply loop ----
export type ChangeKind = 'resolved' | 'new' | 'still_open';

export interface ReplyChange {
  kind: ChangeKind;
  point: string;
  quote: string;
  from_label: ItemLabel;
}

export interface ReplyRequest {
  request: string;
  reply: string;
  replies: string[];
  result: AnalysisResult;
}

// ---- Round 3: saved history (stored only in this browser, opt-in) ----
export interface EditedTexts {
  brief: string;
  checklist: string;
  questions: string;
}

export interface SavedVersion {
  id: string;
  savedAt: string; // ISO date
  label: string;
  result: AnalysisResult;
  texts: EditedTexts;
}

export interface SavedBrief {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  versions: SavedVersion[];
}
