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
}

export interface ApiError {
  message: string;
  kind: 'network' | 'server' | 'invalid';
}
