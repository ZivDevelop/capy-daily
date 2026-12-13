import { neighbors, parse } from './puzzle';
import { rngFromString, shuffle, type Rng } from './rng';
import { difficultyOf, solve } from './solver';

export interface Generated {
  n: number;
  cells: string;
  difficulty: number;
}

/** Rocks are limited to 20% of the cells (brief section 3). */
const MAX_ROCK_FRACTION = 0.2;

function openCellsConnected(n: number, open: boolean[]): boolean {
  const first = open.indexOf(true);
  if (first < 0) return false;
  const seen = new Uint8Array(n * n);
  const st = [first];
  seen[first] = 1;
  let count = 0;
  while (st.length) {
    const c = st.pop() as number;
    count++;
    for (const q of neighbors(n, c)) {
      if (open[q] && !seen[q]) {
        seen[q] = 1;
        st.push(q);
      }
    }
  }
  return count === open.filter(Boolean).length;
}

/** Colour balance rule for Hamiltonian paths on a grid. */
function parityOk(n: number, open: boolean[]): boolean {
  let black = 0;
  let white = 0;
  for (let i = 0; i < open.length; i++) {
    if (!open[i]) continue;
    const r = Math.floor(i / n);
    const c = i % n;
    if ((r + c) % 2 === 0) black++;
    else white++;
  }
  return Math.abs(black - white) <= 1;
}

/** Randomised DFS (Warnsdorff ordering) for a Hamiltonian path over the open cells. */
function hamiltonianPath(n: number, open: boolean[], rng: Rng, budget: number): number[] | null {
  const total = open.filter(Boolean).length;
  const cells = open.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
  const nbr: number[][] = open.map((o, i) => (o ? neighbors(n, i).filter((q) => open[q]) : []));
  const visited = new Uint8Array(n * n);
  const path: number[] = [];
  let nodes = 0;

  const degree = (c: number): number => {
    let d = 0;
    for (const q of nbr[c]) if (!visited[q]) d++;
    return d;
  };

  function dfs(c: number): boolean {
    if (++nodes > budget) return false;
    visited[c] = 1;
    path.push(c);
    if (path.length === total) return true;
    const next = shuffle(nbr[c].filter((q) => !visited[q]), rng).sort((a, b) => degree(a) - degree(b));
    for (const q of next) {
      if (dfs(q)) return true;
      if (nodes > budget) break;
    }
    visited[c] = 0;
    path.pop();
    return false;
  }

  const start = cells[Math.floor(rng() * cells.length)];
  return dfs(start) ? path : null;
}

/**
 * Try to build one puzzle with exactly one solution.
 * Deterministic for a given (n, seed). Returns null if `attempts` is exhausted.
 */
export function generate(n: number, seed: string, attempts = 400): Generated | null {
  for (let a = 0; a < attempts; a++) {
    const rng = rngFromString(`${seed}:${a}`);
    const maxRocks = Math.floor(n * n * MAX_ROCK_FRACTION);
    const minRocks = Math.max(0, Math.floor(maxRocks * 0.8));
    const rocks = minRocks + Math.floor(rng() * (maxRocks - minRocks + 1));
    const open: boolean[] = new Array(n * n).fill(true);
    for (const i of shuffle([...Array(n * n).keys()], rng).slice(0, rocks)) open[i] = false;
    if (!parityOk(n, open) || !openCellsConnected(n, open)) {
      continue;
    }
    const path = hamiltonianPath(n, open, rng, 6000);
    if (!path || path.length < 8) {
      continue;
    }

    const chars: string[] = open.map((o) => (o ? '.' : '#'));
    chars[path[0]] = 'S';
    chars[path[path.length - 1]] = 'E';
    const cells = chars.join('');
    const result = solve(parse({ n, cells }), 2);
    if (result.solutionCount !== 1) {
      continue;
    }
    return { n, cells, difficulty: difficultyOf(result) };
  }
  return null;
}
