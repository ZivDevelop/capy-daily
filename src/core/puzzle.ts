/** Pure puzzle model and move rules. No DOM. Shared by the game and the level tool. */

export const ROCK = 0;
export const GRASS = 1;
export const START = 2;
export const SPRING = 3;

export interface PuzzleDef {
  id: string;
  n: number;
  /** Row-major. S = start, E = spring, # = rock, . = grass */
  cells: string;
  difficulty: number;
}

export interface Parsed {
  n: number;
  kind: Uint8Array;
  start: number;
  spring: number;
  /** Number of grass cells that must be visited (excludes start and spring). */
  grass: number;
}

export function parse(def: { n: number; cells: string }): Parsed {
  const { n, cells } = def;
  if (cells.length !== n * n) throw new Error(`bad puzzle: ${cells.length} cells for n=${n}`);
  const kind = new Uint8Array(n * n);
  let start = -1;
  let spring = -1;
  let grass = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c === '#') kind[i] = ROCK;
    else if (c === '.') {
      kind[i] = GRASS;
      grass++;
    } else if (c === 'S') {
      kind[i] = START;
      start = i;
    } else if (c === 'E') {
      kind[i] = SPRING;
      spring = i;
    } else throw new Error(`bad cell char ${c}`);
  }
  if (start < 0 || spring < 0) throw new Error('puzzle needs a start and a spring');
  return { n, kind, start, spring, grass };
}

/** Orthogonal neighbours in a fixed order: up, right, down, left. */
export function neighbors(n: number, i: number): number[] {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (c < n - 1) out.push(i + 1);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  return out;
}

export interface GameState {
  p: Parsed;
  trail: number[];
  visited: Uint8Array;
  grassVisited: number;
  undos: number;
}

export function newState(p: Parsed): GameState {
  const visited = new Uint8Array(p.n * p.n);
  visited[p.start] = 1;
  return { p, trail: [p.start], visited, grassVisited: 0, undos: 0 };
}

export function head(s: GameState): number {
  return s.trail[s.trail.length - 1];
}

export function isWon(s: GameState): boolean {
  return head(s) === s.p.spring && s.grassVisited === s.p.grass;
}

/** True once every grass cell is on the trail, so the spring may be entered. */
export function springOpen(s: GameState): boolean {
  return s.grassVisited === s.p.grass;
}

export function canMoveTo(s: GameState, i: number): boolean {
  if (isWon(s)) return false;
  if (i < 0 || i >= s.visited.length) return false;
  if (s.visited[i]) return false;
  if (!neighbors(s.p.n, head(s)).includes(i)) return false;
  const k = s.p.kind[i];
  if (k === GRASS) return true;
  if (k === SPRING) return springOpen(s);
  return false;
}

export function legalMoves(s: GameState): number[] {
  return neighbors(s.p.n, head(s)).filter((i) => canMoveTo(s, i));
}

export function moveTo(s: GameState, i: number): boolean {
  if (!canMoveTo(s, i)) return false;
  s.trail.push(i);
  s.visited[i] = 1;
  if (s.p.kind[i] === GRASS) s.grassVisited++;
  return true;
}

/** Steps back one move. Returns the removed cell, or null at the start. */
export function undo(s: GameState): number | null {
  if (s.trail.length <= 1) return null;
  const i = s.trail.pop() as number;
  s.visited[i] = 0;
  if (s.p.kind[i] === GRASS) s.grassVisited--;
  s.undos++;
  return i;
}

/** Back to the start. Counts as one undo. */
export function restart(s: GameState): void {
  if (s.trail.length <= 1) return;
  const undos = s.undos + 1;
  s.visited.fill(0);
  s.visited[s.p.start] = 1;
  s.trail = [s.p.start];
  s.grassVisited = 0;
  s.undos = undos;
}

export function isStuck(s: GameState): boolean {
  return !isWon(s) && legalMoves(s).length === 0;
}
