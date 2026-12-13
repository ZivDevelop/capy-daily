import { GRASS, SPRING, neighbors, newState, legalMoves, moveTo, type Parsed } from './puzzle';

export interface SolveResult {
  solutionCount: number;
  nodesExplored: number;
  /** First solution found, as cell indices from start to spring. */
  solution: number[] | null;
  /** Share of solution steps where only one legal move existed. */
  forcedMoveRatio: number;
}

/**
 * Counts solutions (stops at `limit`) with a DFS.
 * Pruning: after each step every unvisited grass cell must still be reachable
 * from the head through unvisited grass, and the spring must touch that region.
 */
export function solve(p: Parsed, limit = 2): SolveResult {
  const { n, kind } = p;
  const total = n * n;
  const nbr: number[][] = [];
  for (let i = 0; i < total; i++) nbr.push(neighbors(n, i));

  const visited = new Uint8Array(total);
  visited[p.start] = 1;
  const seen = new Uint8Array(total);
  const stack = new Int16Array(total);
  const path: number[] = [p.start];
  let remaining = p.grass;
  let count = 0;
  let nodes = 0;
  let first: number[] | null = null;

  /** Can all remaining grass still be covered, ending at the spring? */
  function viable(from: number): boolean {
    if (remaining === 0) return nbr[from].includes(p.spring);
    seen.fill(0);
    let sp = 0;
    let reached = 0;
    let springTouched = false;
    // Seed with grass neighbours of `from`.
    for (const q of nbr[from]) {
      if (q === p.spring) springTouched = true;
      if (kind[q] === GRASS && !visited[q] && !seen[q]) {
        seen[q] = 1;
        stack[sp++] = q;
      }
    }
    while (sp > 0) {
      const c = stack[--sp];
      reached++;
      for (const q of nbr[c]) {
        if (q === p.spring) springTouched = true;
        else if (kind[q] === GRASS && !visited[q] && !seen[q]) {
          seen[q] = 1;
          stack[sp++] = q;
        }
      }
    }
    return reached === remaining && springTouched;
  }

  function dfs(h: number): void {
    nodes++;
    for (const c of nbr[h]) {
      if (count >= limit) return;
      if (visited[c]) continue;
      if (kind[c] === SPRING) {
        if (remaining === 0) {
          count++;
          if (!first) first = [...path, c];
        }
        continue;
      }
      if (kind[c] !== GRASS) continue;
      visited[c] = 1;
      remaining--;
      path.push(c);
      if (viable(c)) dfs(c);
      path.pop();
      remaining++;
      visited[c] = 0;
    }
  }

  if (viable(p.start)) dfs(p.start);

  let forced = 0;
  if (first) {
    const sol = first as number[];
    const s = newState(p);
    for (let i = 1; i < sol.length; i++) {
      if (legalMoves(s).length === 1) forced++;
      moveTo(s, sol[i]);
    }
    forced = forced / (sol.length - 1);
  }
  return { solutionCount: count, nodesExplored: nodes, solution: first, forcedMoveRatio: forced };
}

/** difficulty = log2(nodes) * (1 - forcedMoveRatio), rounded to 2 decimals. */
export function difficultyOf(r: SolveResult): number {
  const d = Math.log2(r.nodesExplored + 1) * (1 - r.forcedMoveRatio);
  return Math.round(d * 100) / 100;
}
