/** Persistence. localStorage is wrapped in try/catch with an in-memory fallback (incognito). */

export interface DailyRecord {
  time: number; // seconds
  undos: number;
  hints: number;
}

export type PracticeKey = 'easy' | 'medium' | 'hard';

export interface Save {
  v: 1;
  /** Keyed by puzzle id, e.g. d-2027-01-01 */
  daily: Record<string, DailyRecord>;
  /** `last` is the date (YYYY-MM-DD) of the last daily solved on its own day. */
  streak: { count: number; last: string; best: number };
  practice: Record<PracticeKey, number>;
  unlocked: string[];
  mute: boolean;
  seenHelp: boolean;
}

const KEY = 'capy-daily-v1';
let mem: Save | null = null;

function fresh(): Save {
  return {
    v: 1,
    daily: {},
    streak: { count: 0, last: '', best: 0 },
    practice: { easy: 0, medium: 0, hard: 0 },
    unlocked: [],
    mute: false,
    seenHelp: false,
  };
}

export function load(): Save {
  if (mem) return mem;
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Save>;
      mem = {
        ...base,
        ...p,
        streak: { ...base.streak, ...(p.streak ?? {}) },
        practice: { ...base.practice, ...(p.practice ?? {}) },
        daily: { ...(p.daily ?? {}) },
        unlocked: Array.isArray(p.unlocked) ? p.unlocked : [],
        v: 1,
      };
      return mem;
    }
  } catch {
    /* storage unavailable or corrupt: fall through to a fresh save */
  }
  mem = base;
  return mem;
}

export function persist(): void {
  if (!mem) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* in-memory only */
  }
}

/** Date helpers (UTC, as the brief requires). */
export function addDays(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}
