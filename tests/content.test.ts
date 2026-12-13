import { describe, expect, it } from 'vitest';
import daily from '../src/content/daily-2027.json';
import easy from '../src/content/practice-easy.json';
import medium from '../src/content/practice-medium.json';
import hard from '../src/content/practice-hard.json';
import { parse, type PuzzleDef } from '../src/core/puzzle';
import { solve } from '../src/core/solver';

const median = (xs: number[]): number => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};

describe('bundled content', () => {
  const all = [...(daily as PuzzleDef[]), ...(easy as PuzzleDef[]), ...(medium as PuzzleDef[]), ...(hard as PuzzleDef[])];

  it('has the expected counts', () => {
    expect(daily).toHaveLength(365);
    expect(easy).toHaveLength(300);
    expect(medium).toHaveLength(300);
    expect(hard).toHaveLength(300);
  });

  it('every puzzle has exactly one solution', () => {
    for (const p of all) expect(solve(parse(p), 2).solutionCount, p.id).toBe(1);
  });

  it('rocks never exceed 20% and sizes follow the weekday rule', () => {
    for (const p of all) expect(p.cells.split('#').length - 1, p.id).toBeLessThanOrEqual(Math.floor(p.n * p.n * 0.2));
    for (const d of daily as PuzzleDef[]) {
      const dow = new Date(`${d.id.slice(2)}T00:00:00Z`).getUTCDay();
      const want = dow === 1 || dow === 2 ? 5 : dow === 3 || dow === 4 ? 6 : 7;
      expect(d.n, d.id).toBe(want);
    }
  });

  it('daily ids are unique and cover every date in 2027', () => {
    const ids = new Set((daily as PuzzleDef[]).map((d) => d.id));
    expect(ids.size).toBe(365);
    expect(ids.has('d-2027-01-01')).toBe(true);
    expect(ids.has('d-2027-12-31')).toBe(true);
  });

  it('difficulty rises across packs and inside each pack', () => {
    const e = (easy as PuzzleDef[]).map((p) => p.difficulty);
    const m = (medium as PuzzleDef[]).map((p) => p.difficulty);
    const h = (hard as PuzzleDef[]).map((p) => p.difficulty);
    expect(median(e)).toBeLessThan(median(m));
    expect(median(m)).toBeLessThan(median(h));
    for (const pack of [e, m, h]) {
      expect(median(pack.slice(150))).toBeGreaterThan(median(pack.slice(0, 150)));
    }
  });
});
