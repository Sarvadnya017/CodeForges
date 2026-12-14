/**
 * Improvement 3: saved brief history with privacy controls.
 *
 * Privacy by design:
 *  - OFF by default. Nothing is written unless the user turns saving on.
 *  - Stored only in this browser (localStorage). Nothing is sent to our server.
 *  - The user can delete one version, one brief, or everything.
 */
import type { SavedBrief, SavedVersion, AnalysisResult, EditedTexts } from './types';

const DATA_KEY = 'briefready.history.v1';
const FLAG_KEY = 'briefready.saveEnabled.v1';
export const MAX_BRIEFS = 20;
export const MAX_VERSIONS = 15;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** localStorage can throw (private mode, blocked cookies). Return null when unavailable. */
export function getStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = '__briefready_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function isSavingEnabled(storage: StorageLike | null): boolean {
  try {
    return !!storage && storage.getItem(FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSavingEnabled(storage: StorageLike | null, on: boolean): boolean {
  if (!storage) return false;
  try {
    if (on) storage.setItem(FLAG_KEY, '1');
    else storage.removeItem(FLAG_KEY);
    return true;
  } catch {
    return false;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

export function loadAll(storage: StorageLike | null): SavedBrief[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(DATA_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is SavedBrief =>
        isObj(b) && typeof b.id === 'string' && typeof b.title === 'string' && Array.isArray(b.versions),
    );
  } catch {
    return []; // corrupted data: behave as empty instead of crashing the app
  }
}

function persist(storage: StorageLike, briefs: SavedBrief[]): boolean {
  try {
    storage.setItem(DATA_KEY, JSON.stringify(briefs));
    return true;
  } catch {
    return false; // quota exceeded etc.
  }
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function titleFrom(request: string): string {
  const oneLine = request.replace(/\s+/g, ' ').trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 57)}...` : oneLine || 'Untitled brief';
}

export interface SaveOutcome {
  ok: boolean;
  briefId: string | null;
  message: string;
}

/** Save the current state as a new version (creating the brief on first save). */
export function saveVersion(
  storage: StorageLike | null,
  args: { briefId: string | null; result: AnalysisResult; texts: EditedTexts; now?: Date },
): SaveOutcome {
  if (!storage || !isSavingEnabled(storage)) {
    return { ok: false, briefId: args.briefId, message: 'Saving is off. Turn it on first.' };
  }
  const now = (args.now ?? new Date()).toISOString();
  const briefs = loadAll(storage);
  let brief = args.briefId ? briefs.find((b) => b.id === args.briefId) : undefined;
  if (!brief) {
    brief = { id: uid(), title: titleFrom(args.result.original_request), createdAt: now, updatedAt: now, versions: [] };
    briefs.unshift(brief);
  }
  const n = brief.versions.length + 1;
  const replies = args.result.replies?.length ?? 0;
  const version: SavedVersion = {
    id: uid(),
    savedAt: now,
    label: replies > 0 ? `Version ${n} (after ${replies} client ${replies === 1 ? 'reply' : 'replies'})` : `Version ${n}`,
    result: args.result,
    texts: args.texts,
  };
  brief.versions.push(version);
  if (brief.versions.length > MAX_VERSIONS) brief.versions.splice(0, brief.versions.length - MAX_VERSIONS);
  brief.updatedAt = now;
  briefs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  if (briefs.length > MAX_BRIEFS) briefs.length = MAX_BRIEFS;

  if (!persist(storage, briefs)) {
    return { ok: false, briefId: brief.id, message: 'Could not save: the browser storage is full or blocked.' };
  }
  return { ok: true, briefId: brief.id, message: `${version.label} saved on this device.` };
}

export function deleteVersion(storage: StorageLike | null, briefId: string, versionId: string): SavedBrief[] {
  if (!storage) return [];
  const briefs = loadAll(storage)
    .map((b) => (b.id === briefId ? { ...b, versions: b.versions.filter((v) => v.id !== versionId) } : b))
    .filter((b) => b.versions.length > 0);
  persist(storage, briefs);
  return briefs;
}

export function deleteBrief(storage: StorageLike | null, briefId: string): SavedBrief[] {
  if (!storage) return [];
  const briefs = loadAll(storage).filter((b) => b.id !== briefId);
  persist(storage, briefs);
  return briefs;
}

/** Remove every saved brief from this browser. */
export function deleteAll(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(DATA_KEY);
  } catch {
    /* nothing more we can do */
  }
}

// ------------------------------------------------------------ compare ----

export interface DiffLine {
  type: 'same' | 'add' | 'del';
  text: string;
}

/** Line diff (longest common subsequence). Inputs are small (a brief), so O(n*m) is fine. */
export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: a[i++] });
    } else {
      out.push({ type: 'add', text: b[j++] });
    }
  }
  while (i < a.length) out.push({ type: 'del', text: a[i++] });
  while (j < b.length) out.push({ type: 'add', text: b[j++] });
  return out;
}
