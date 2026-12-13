import daily from './content/daily-2027.json';
import easy from './content/practice-easy.json';
import medium from './content/practice-medium.json';
import hard from './content/practice-hard.json';
import type { PuzzleDef } from './core/puzzle';
import type { PracticeKey } from './state/storage';
import { addDays } from './state/storage';

export const LAUNCH = '2027-01-01';
export const LAST_DAY = '2027-12-31';

const dailyById = new Map<string, PuzzleDef>((daily as PuzzleDef[]).map((p) => [p.id, p]));

export const PRACTICE: Record<PracticeKey, PuzzleDef[]> = {
  easy: easy as PuzzleDef[],
  medium: medium as PuzzleDef[],
  hard: hard as PuzzleDef[],
};

export const PRACTICE_META: Record<PracticeKey, { label: string; n: number }> = {
  easy: { label: 'Easy', n: 5 },
  medium: { label: 'Medium', n: 6 },
  hard: { label: 'Hard', n: 7 },
};

export interface DailyInfo {
  date: string;
  id: string;
  /** 1 on launch day. */
  number: number;
  def: PuzzleDef;
}

/** Real UTC date, or `?date=YYYY-MM-DD` for testing. */
export function utcToday(): string {
  const q = new URLSearchParams(location.search).get('date');
  if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
  return new Date().toISOString().slice(0, 10);
}

/**
 * Before launch the first daily is shown as a preview; after the last day the
 * final puzzle is shown (a regenerated 2028 pack replaces it before then).
 */
export function clampDate(date: string): string {
  if (date < LAUNCH) return LAUNCH;
  if (date > LAST_DAY) return LAST_DAY;
  return date;
}

export function dayNumber(date: string): number {
  const a = Date.UTC(+LAUNCH.slice(0, 4), +LAUNCH.slice(5, 7) - 1, +LAUNCH.slice(8, 10));
  const b = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
  return Math.round((b - a) / 86400000) + 1;
}

export function dailyFor(date: string): DailyInfo {
  const d = clampDate(date);
  const def = dailyById.get(`d-${d}`);
  if (!def) throw new Error(`no daily puzzle for ${d}`);
  return { date: d, id: def.id, number: dayNumber(d), def };
}

export function today(): DailyInfo {
  return dailyFor(utcToday());
}

/** Past dailies, newest first, ending at today's puzzle. */
export function archiveDates(): string[] {
  const end = today().date;
  const out: string[] = [];
  for (let d = end; d >= LAUNCH; d = addDays(d, -1)) out.push(d);
  return out;
}

export function findPuzzle(id: string): PuzzleDef | null {
  const d = dailyById.get(id);
  if (d) return d;
  for (const k of Object.keys(PRACTICE) as PracticeKey[]) {
    const p = PRACTICE[k].find((x) => x.id === id);
    if (p) return p;
  }
  return null;
}
