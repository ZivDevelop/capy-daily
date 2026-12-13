/**
 * Level tool: generates the 2027 daily pack and three practice packs.
 * Usage: npm run levelgen
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, type Generated } from '../../src/core/generate';
import { parse, type PuzzleDef } from '../../src/core/puzzle';
import { rngFromString, shuffle } from '../../src/core/rng';
import { solve } from '../../src/core/solver';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../src/content');
const POOL: Record<number, number> = { 5: 500, 6: 500, 7: 600 };
const PRACTICE = 300;
const YEAR = 2027;

/** Monday/Tuesday 5x5, Wednesday/Thursday 6x6, Friday to Sunday 7x7 (UTC). */
export function sizeForWeekday(dow: number): number {
  if (dow === 1 || dow === 2) return 5;
  if (dow === 3 || dow === 4) return 6;
  return 7;
}

function buildPool(n: number): Generated[] {
  const seen = new Set<string>();
  const out: Generated[] = [];
  const t0 = Date.now();
  const cap = POOL[n] * 400;
  for (let i = 0; out.length < POOL[n] && i < cap; i++) {
    const g = generate(n, `pool-${n}-${i}`, 100);
    if (!g || seen.has(g.cells)) continue;
    seen.add(g.cells);
    out.push(g);
    if (out.length % 100 === 0) console.log(`  ${n}x${n}: ${out.length}/${POOL[n]} (${Math.round((Date.now() - t0) / 1000)}s)`);
  }
  if (out.length < POOL[n]) throw new Error(`could only generate ${out.length} puzzles for ${n}x${n}`);
  return out.sort((a, b) => a.difficulty - b.difficulty);
}

function main(): void {
  const t0 = Date.now();
  const days: { date: string; n: number }[] = [];
  for (let d = Date.UTC(YEAR, 0, 1); new Date(d).getUTCFullYear() === YEAR; d += 86400000) {
    const dt = new Date(d);
    days.push({ date: dt.toISOString().slice(0, 10), n: sizeForWeekday(dt.getUTCDay()) });
  }

  const daily: PuzzleDef[] = [];
  const practice: Record<number, PuzzleDef[]> = {};
  for (const n of [5, 6, 7]) {
    console.log(`Generating ${n}x${n} pool...`);
    const pool = buildPool(n);
    const need = days.filter((d) => d.n === n);
    // Dailies come from the middle 60% of the difficulty range.
    const lo = Math.floor(pool.length * 0.2);
    const hi = Math.floor(pool.length * 0.8);
    const rng = rngFromString(`daily-${YEAR}-${n}`);
    const band = shuffle(pool.slice(lo, hi), rng);
    if (band.length < need.length) throw new Error(`middle band too small for ${n}x${n}`);
    const used = new Set<Generated>();
    need.forEach((day, i) => {
      const g = band[i];
      used.add(g);
      daily.push({ id: `d-${day.date}`, n, cells: g.cells, difficulty: g.difficulty });
    });
    const rest = shuffle(
      pool.filter((g) => !used.has(g)),
      rngFromString(`practice-${n}`),
    ).slice(0, PRACTICE);
    if (rest.length < PRACTICE) throw new Error(`not enough practice puzzles for ${n}x${n}`);
    practice[n] = rest
      .sort((a, b) => a.difficulty - b.difficulty)
      .map((g, i) => ({ id: `p${n}-${String(i + 1).padStart(3, '0')}`, n, cells: g.cells, difficulty: g.difficulty }));
  }
  daily.sort((a, b) => a.id.localeCompare(b.id));

  // Final validation pass: every shipped puzzle must have exactly one solution.
  for (const p of [...daily, ...practice[5], ...practice[6], ...practice[7]]) {
    const r = solve(parse(p), 2);
    if (r.solutionCount !== 1) throw new Error(`puzzle ${p.id} has ${r.solutionCount} solutions`);
  }

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `daily-${YEAR}.json`), JSON.stringify(daily));
  writeFileSync(join(OUT, 'practice-easy.json'), JSON.stringify(practice[5]));
  writeFileSync(join(OUT, 'practice-medium.json'), JSON.stringify(practice[6]));
  writeFileSync(join(OUT, 'practice-hard.json'), JSON.stringify(practice[7]));
  console.log(`Done: ${daily.length} dailies + ${PRACTICE * 3} practice puzzles in ${Math.round((Date.now() - t0) / 1000)}s`);
}

main();
