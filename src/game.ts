import { synth } from './audio/synth';
import {
  GRASS,
  head,
  isStuck,
  isWon,
  moveTo,
  neighbors,
  newState,
  parse,
  restart,
  springOpen,
  undo,
  type GameState,
  type PuzzleDef,
} from './core/puzzle';
import { hashString } from './core/rng';
import { solve } from './core/solver';
import { platform } from './platform/ads';
import { showRewarded } from './platform/adflow';
import { track } from './platform/analytics';
import type { BoardView } from './render/board';
import { shareText } from './share';
import { addDays, load, persist, type PracticeKey } from './state/storage';

export type Mode = 'daily' | 'practice' | 'archive';

export interface PlayConfig {
  mode: Mode;
  def: PuzzleDef;
  /** Header title, e.g. "Daily #42". */
  title: string;
  /** Share title, e.g. "Capy Daily #42". */
  shareTitle: string;
  date?: string;
  practiceKey?: PracticeKey;
  practiceIndex?: number;
}

export interface WinResult {
  time: number;
  undos: number;
  hints: number;
  scored: boolean;
  streak: number;
  newBest: boolean;
  share: string;
}

export interface Hud {
  ms: number;
  undos: number;
  hints: number;
  left: number;
}

export interface GameHooks {
  onHud(h: Hud): void;
  onStuck(b: boolean): void;
  onWin(r: WinResult): void;
  onToast(msg: string): void;
  onBusy(b: boolean): void;
}

class Timer {
  private acc = 0;
  private t0: number | null = null;
  get ms(): number {
    return this.acc + (this.t0 === null ? 0 : performance.now() - this.t0);
  }
  start(): void {
    if (this.t0 === null) this.t0 = performance.now();
  }
  pause(): void {
    if (this.t0 !== null) {
      this.acc += performance.now() - this.t0;
      this.t0 = null;
    }
  }
}

export class Game {
  readonly state: GameState;
  private readonly solution: number[];
  private readonly timer = new Timer();
  private started = false;
  private won = false;
  private paused = false;
  private busy = false;
  private closed = false;
  private stuckReported = false;
  private hints = 0;
  private readonly hudTimer: number;

  constructor(
    private readonly board: BoardView,
    readonly cfg: PlayConfig,
    private readonly hooks: GameHooks,
    reduce: boolean,
  ) {
    const parsed = parse(cfg.def);
    this.state = newState(parsed);
    this.solution = solve(parsed, 1).solution ?? [];
    const hue = hashString(cfg.def.id) % 360;
    board.setPuzzle(this.state, hue, reduce);
    track('level_start', { mode: cfg.mode, level_id: cfg.def.id, n: cfg.def.n });
    this.hudTimer = window.setInterval(() => this.pushHud(), 250);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.pushHud();
  }

  // ---- input -----------------------------------------------------------------

  private get canAct(): boolean {
    return !this.closed && !this.won && !this.paused && !this.busy;
  }

  /** Tap or click on a cell. */
  tapCell(idx: number): void {
    if (!this.canAct || idx === head(this.state)) return;
    this.tryMove(idx, true);
  }

  /** The pointer dragged onto a new cell: step forward, or step back onto the previous cell. */
  dragCell(idx: number): void {
    if (!this.canAct) return;
    const t = this.state.trail;
    if (t.length >= 2 && idx === t[t.length - 2]) {
      this.undoMove();
      return;
    }
    if (idx !== head(this.state)) this.tryMove(idx, false);
  }

  /** dx/dy are -1, 0 or 1; a move off the board just shakes the capy. */
  keyMove(dx: number, dy: number): void {
    if (!this.canAct) return;
    const n = this.state.p.n;
    const h = head(this.state);
    const col = (h % n) + dx;
    const row = Math.floor(h / n) + dy;
    if (col < 0 || row < 0 || col >= n || row >= n) {
      this.board.shake();
      synth.bump();
      return;
    }
    this.tryMove(row * n + col, true);
  }

  private tryMove(idx: number, feedback: boolean): boolean {
    const s = this.state;
    const wasOpen = springOpen(s);
    const prevLen = s.trail.length;
    const h = head(s);
    if (!moveTo(s, idx)) {
      if (feedback) {
        if (idx === s.p.spring && neighbors(s.p.n, h).includes(idx) && !springOpen(s)) this.board.wiggleSpring();
        else this.board.shake();
        synth.bump();
      }
      return false;
    }
    this.firstInput();
    this.board.onMove(idx);
    synth.hop(prevLen - 1);
    if (s.p.kind[idx] === GRASS) synth.pop();
    if (!wasOpen && springOpen(s)) window.setTimeout(() => synth.springReady(), 150);
    if (isWon(s)) {
      this.finish();
    } else if (isStuck(s)) {
      this.board.setStuck(true);
      this.hooks.onStuck(true);
      window.setTimeout(() => synth.bonk(), 170);
      if (!this.stuckReported) {
        this.stuckReported = true;
        track('level_stuck', { level_id: this.cfg.def.id, moves: s.trail.length - 1 });
      }
    }
    this.pushHud();
    return true;
  }

  undoMove(): void {
    if (!this.canAct) return;
    const removed = undo(this.state);
    if (removed === null) {
      synth.bump();
      return;
    }
    this.board.onUndo(removed);
    synth.undo();
    this.board.setStuck(false);
    this.hooks.onStuck(false);
    track('booster_used', { type: 'undo', level_id: this.cfg.def.id });
    this.pushHud();
  }

  restartPuzzle(): void {
    if (!this.canAct || this.state.trail.length <= 1) return;
    restart(this.state);
    this.board.onUndo(-1, true);
    synth.restart();
    this.board.setStuck(false);
    this.hooks.onStuck(false);
    track('booster_used', { type: 'restart', level_id: this.cfg.def.id });
    this.pushHud();
  }

  // ---- rewarded hint -----------------------------------------------------------

  /** Offered only from the pause/hint menu. Returns true if a hint was granted. */
  async requestHint(): Promise<boolean> {
    if (this.closed || this.won || this.busy) return false;
    const wasRunning = this.started && !this.paused;
    if (wasRunning) {
      this.timer.pause();
      platform.gameplayStop();
    }
    const ok = await showRewarded('hint', (b) => {
      this.busy = b;
      this.hooks.onBusy(b);
    });
    if (!ok) {
      this.hooks.onToast('No ad available right now. Try again in a bit.');
      return false;
    }
    this.hints++;
    track('booster_used', { type: 'hint', level_id: this.cfg.def.id });
    synth.hint();
    const t = this.state.trail;
    const sol = this.solution;
    let lcp = 0;
    while (lcp < t.length && lcp < sol.length && t[lcp] === sol[lcp]) lcp++;
    if (lcp === t.length) {
      this.board.showHint([sol[lcp]]);
      this.hooks.onToast('Try the glowing tile!');
    } else {
      this.board.showHint([sol[lcp - 1]]);
      this.hooks.onToast('Wrong turn. Undo back to the glowing tile.');
    }
    this.pushHud();
    return true;
  }

  // ---- pause -------------------------------------------------------------------

  pause(): void {
    if (this.closed || this.won || this.paused) return;
    this.paused = true;
    this.timer.pause();
    if (this.started) platform.gameplayStop();
  }

  resume(): void {
    if (this.closed || !this.paused) return;
    this.paused = false;
    if (this.started && !this.won) {
      this.timer.start();
      platform.gameplayStart();
    }
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get isWon(): boolean {
    return this.won;
  }

  get isBusy(): boolean {
    return this.busy;
  }

  // ---- lifecycle -----------------------------------------------------------------

  private firstInput(): void {
    if (this.started) return;
    this.started = true;
    this.timer.start();
    platform.gameplayStart();
  }

  private readonly onVisibility = (): void => {
    if (this.closed || this.won || !this.started) return;
    if (document.hidden) {
      this.timer.pause();
      platform.gameplayStop();
    } else if (!this.paused && !this.busy) {
      this.timer.start();
      platform.gameplayStart();
    }
  };

  private finish(): void {
    this.won = true;
    this.timer.pause();
    platform.gameplayStop();
    window.clearInterval(this.hudTimer);
    const s = this.state;
    const time = Math.round(this.timer.ms / 100) / 10;
    const save = load();
    const { def, mode } = this.cfg;
    let scored = false;
    let streak = 0;
    let newBest = false;

    if (mode === 'daily' || mode === 'archive') {
      scored = !save.daily[def.id];
      if (scored) save.daily[def.id] = { time, undos: s.undos, hints: this.hints };
    }
    if (mode === 'daily' && scored && this.cfg.date) {
      const date = this.cfg.date;
      if (save.streak.last !== date) {
        save.streak.count = save.streak.last === addDays(date, -1) ? save.streak.count + 1 : 1;
        save.streak.last = date;
        if (save.streak.count > save.streak.best) {
          save.streak.best = save.streak.count;
          newBest = save.streak.count > 1;
        }
      }
    }
    if (mode === 'daily') streak = save.streak.count;
    if (mode === 'practice' && this.cfg.practiceKey !== undefined && this.cfg.practiceIndex !== undefined) {
      save.practice[this.cfg.practiceKey] = Math.max(save.practice[this.cfg.practiceKey], this.cfg.practiceIndex + 1);
      scored = true;
    }
    persist();

    track('level_complete', {
      mode,
      level_id: def.id,
      n: def.n,
      time_s: time,
      undos: s.undos,
      hints: this.hints,
    });

    const result: WinResult = {
      time,
      undos: s.undos,
      hints: this.hints,
      scored,
      streak,
      newBest,
      share: shareText({
        title: this.cfg.shareTitle,
        n: def.n,
        time,
        undos: s.undos,
        hints: this.hints,
        streak: mode === 'daily' ? streak : undefined,
      }),
    };
    this.pushHud();
    void this.board.playWin().then(() => {
      if (!this.closed) this.hooks.onWin(result);
    });
  }

  /** Leaving the puzzle (back to menus, or starting another). */
  close(): void {
    if (this.closed) return;
    if (this.started && !this.won) {
      track('level_fail', {
        mode: this.cfg.mode,
        level_id: this.cfg.def.id,
        n: this.cfg.def.n,
        time_s: Math.round(this.timer.ms / 100) / 10,
        moves: this.state.trail.length - 1,
      });
      platform.gameplayStop();
    }
    this.closed = true;
    window.clearInterval(this.hudTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  private pushHud(): void {
    const s = this.state;
    this.hooks.onHud({ ms: this.timer.ms, undos: s.undos, hints: this.hints, left: s.p.grass - s.grassVisited });
  }
}
