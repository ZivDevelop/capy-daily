import { describe, expect, it } from 'vitest';
import {
  canMoveTo,
  head,
  isStuck,
  isWon,
  legalMoves,
  moveTo,
  newState,
  parse,
  restart,
  undo,
} from '../src/core/puzzle';
import { generate } from '../src/core/generate';
import { rngFromString } from '../src/core/rng';
import { solve } from '../src/core/solver';

// Hand-made 3x3 fixtures (S start, E spring, # rock, . grass).
// UNIQUE: S . .   exactly one route: 0,1,2,5,8,7,6
//         # # .
//         E . .
const UNIQUE = { n: 3, cells: 'S..' + '##.' + 'E..' };
// TWO: open board, corner to opposite corner: the row snake and the column snake.
const TWO = { n: 3, cells: 'S..' + '...' + '..E' };
// UNSOLVABLE: the spring can only be reached before grass cell 6 is visited.
const UNSOLVABLE = { n: 3, cells: 'S.#' + '#.#' + '..E' };

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = rngFromString('x');
    const b = rngFromString('x');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(rngFromString('y')()).not.toBe(rngFromString('x')());
  });
});

describe('move rules', () => {
  const p = parse({ n: 2, cells: 'S.' + '.E' });

  it('allows adjacent grass, blocks the spring until all grass is visited', () => {
    const s = newState(p);
    expect(canMoveTo(s, 1)).toBe(true);
    expect(canMoveTo(s, 3)).toBe(false); // not adjacent
    moveTo(s, 1);
    expect(canMoveTo(s, 3)).toBe(false); // spring closed: grass at 2 unvisited
    expect(isStuck(s)).toBe(true); // 1's neighbours: 0 visited, 3 closed
    undo(s);
    moveTo(s, 2);
    expect(legalMoves(s)).toEqual([]); // cell 1 still unvisited, so the spring stays closed
  });

  it('wins when the spring is entered after every grass cell', () => {
    const s = parse({ n: 3, cells: 'S..' + '...' + '..E' });
    const st = newState(s);
    for (const i of [1, 2, 5, 4, 3, 6, 7, 8]) expect(moveTo(st, i)).toBe(true);
    expect(isWon(st)).toBe(true);
    expect(head(st)).toBe(8);
    expect(canMoveTo(st, 5)).toBe(false); // finished
  });

  it('undo and restart count as undos', () => {
    const st = newState(parse({ n: 3, cells: 'S..' + '...' + '..E' }));
    moveTo(st, 1);
    moveTo(st, 2);
    expect(undo(st)).toBe(2);
    expect(st.undos).toBe(1);
    restart(st);
    expect(st.undos).toBe(2);
    expect(st.trail).toEqual([0]);
    expect(st.grassVisited).toBe(0);
    expect(undo(st)).toBeNull();
  });

  it('rocks are never enterable', () => {
    const st = newState(parse(UNIQUE));
    expect(canMoveTo(st, 3)).toBe(false);
  });
});

describe('solver', () => {
  it('finds a unique solution', () => {
    const r = solve(parse(UNIQUE), 2);
    expect(r.solutionCount).toBe(1);
    expect(r.solution?.[0]).toBe(0);
    expect(r.solution?.at(-1)).toBe(6);
  });

  it('detects multiple solutions', () => {
    expect(solve(parse(TWO), 2).solutionCount).toBe(2);
    expect(solve(parse(TWO), 10).solutionCount).toBe(2); // exactly two routes exist
  });

  it('reports zero for unsolvable boards', () => {
    expect(solve(parse(UNSOLVABLE), 2).solutionCount).toBe(0);
  });

  it('solution replays to a win', () => {
    const p = parse(UNIQUE);
    const r = solve(p, 2);
    const st = newState(p);
    for (const i of (r.solution as number[]).slice(1)) expect(moveTo(st, i)).toBe(true);
    expect(isWon(st)).toBe(true);
  });
});

describe('generator', () => {
  it('is deterministic and produces unique-solution puzzles', () => {
    const a = generate(5, 'det-1');
    const b = generate(5, 'det-1');
    expect(a).not.toBeNull();
    expect(a).toEqual(b);
    expect(solve(parse(a!), 2).solutionCount).toBe(1);
    expect(a!.cells.split('#').length - 1).toBeLessThanOrEqual(Math.floor(25 * 0.2));
  });
});
