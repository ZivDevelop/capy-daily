import { GRASS, ROCK, SPRING, START, head, isWon, legalMoves, springOpen, type GameState } from '../core/puzzle';
import { drawCapy } from './capy';
import { synth } from '../audio/synth';
import { Particles, clamp, easeInOutQuad, easeOutBack, easeOutCubic, lerp } from './tween';

interface Hop {
  sx: number;
  sy: number;
  to: number;
  t0: number;
  dur: number;
}

interface Ring {
  x: number;
  y: number;
  t0: number;
  dur: number;
  maxR: number;
  color: string;
  width: number;
}

interface WinTimeline {
  landAt: number;
  fired: number; // fruit pulses already fired
  chord: boolean;
  resolve: () => void;
  done: boolean;
}

const CONFETTI = ['#ff9f1c', '#ffd166', '#7bc86c', '#5ec8e5', '#ff7aa2', '#b08cff'];

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

function hash(i: number): number {
  let h = (i + 1) * 2654435761;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class BoardView {
  private readonly ctx: CanvasRenderingContext2D;
  private state: GameState | null = null;
  private hue = 20;
  private reduce = false;
  private dpr = 1;
  private W = 0;
  private H = 0;
  private cs = 40;
  private ox = 0;
  private oy = 0;

  private readonly particles = new Particles();
  private rings: Ring[] = [];
  private hop: Hop | null = null;
  private face = 1;
  private landAt = -1e9;
  private fruit = new Map<number, number>();
  private fruitPulse = new Map<number, number>();
  private introAt = 0;
  private stuckTarget = 0;
  private stuckA = 0;
  private hint: { cells: number[]; until: number } | null = null;
  private shakeAt = -1e9;
  private wiggleAt = -1e9;
  private win: WinTimeline | null = null;
  private happyAt = -1;
  private sweep = -1; // -1: off, 0..1 progress of the win highlight along the trail
  private steamClock = 0;
  private lastDraw = 0;
  private lastFrame = 0;
  private raf = 0;
  private alive = true;
  private readonly ro: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('2d canvas unavailable');
    this.ctx = c;
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(canvas);
    this.layout();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }

  // ---- public API --------------------------------------------------------

  setPuzzle(state: GameState, hue: number, reduce: boolean): void {
    this.state = state;
    this.hue = hue;
    this.reduce = reduce;
    this.fruit.clear();
    this.fruitPulse.clear();
    this.hop = null;
    this.win = null;
    this.happyAt = -1;
    this.sweep = -1;
    this.stuckTarget = 0;
    this.stuckA = 0;
    this.hint = null;
    this.face = 1;
    this.particles.list = [];
    this.rings = [];
    this.introAt = performance.now();
    this.layout();
  }

  /** Index of the cell under a screen point, or -1. */
  cellAt(clientX: number, clientY: number): number {
    if (!this.state) return -1;
    const r = this.canvas.getBoundingClientRect();
    const x = clientX - r.left - this.ox;
    const y = clientY - r.top - this.oy;
    const n = this.state.p.n;
    const col = Math.floor(x / this.cs);
    const row = Math.floor(y / this.cs);
    if (col < 0 || row < 0 || col >= n || row >= n) return -1;
    return row * n + col;
  }

  /** The state has already been advanced; animate the capy hopping `to`. */
  onMove(to: number): void {
    if (!this.state) return;
    const now = performance.now();
    const fast = !!this.hop;
    const from = this.capyGround(now);
    this.startHop(from.x, from.y, to, now, fast ? 105 : 150);
    if (this.state.p.kind[to] === GRASS) this.fruit.set(to, now + (fast ? 105 : 150));
    this.hint = null;
  }

  onUndo(removed: number, restarted = false): void {
    if (!this.state) return;
    const now = performance.now();
    const from = this.capyGround(now);
    const cells = restarted ? [...this.fruit.keys()] : [removed];
    for (const idx of cells) {
      if (!this.fruit.has(idx)) continue;
      const c = this.center(idx);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 + Math.random();
        this.particles.emit({
          x: c.x,
          y: c.y,
          vx: Math.cos(a) * this.cs * 1.4,
          vy: Math.sin(a) * this.cs * 1.4 - this.cs * 0.5,
          g: this.cs * 5,
          life: 0.4,
          max: 0.4,
          size: this.cs * 0.05,
          color: '#ff9f1c',
        });
      }
      this.fruit.delete(idx);
    }
    this.startHop(from.x, from.y, head(this.state), now, restarted ? 190 : 120);
    this.stuckTarget = 0;
    this.hint = null;
  }

  shake(): void {
    this.shakeAt = performance.now();
  }

  wiggleSpring(): void {
    this.wiggleAt = performance.now();
  }

  setStuck(b: boolean): void {
    this.stuckTarget = b ? 1 : 0;
  }

  showHint(cells: number[], ms = 3200): void {
    this.hint = { cells, until: performance.now() + ms };
  }

  /** Plays the win sequence. Resolves when the result card should appear. */
  playWin(): Promise<void> {
    return new Promise((resolve) => {
      const now = performance.now();
      const dur = this.hop ? this.hop.t0 + this.hop.dur : now;
      this.win = { landAt: Math.max(now, dur), fired: 0, chord: false, resolve, done: false };
    });
  }

  // ---- layout --------------------------------------------------------------

  private layout(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.W = Math.max(1, this.canvas.clientWidth);
    this.H = Math.max(1, this.canvas.clientHeight);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    const n = this.state?.p.n ?? 5;
    this.cs = Math.floor(Math.min(this.W, this.H) / (n + 0.6));
    this.ox = (this.W - n * this.cs) / 2;
    this.oy = (this.H - n * this.cs) / 2;
    this.lastDraw = 0;
  }

  private center(idx: number): { x: number; y: number } {
    const n = this.state?.p.n ?? 5;
    return { x: this.ox + ((idx % n) + 0.5) * this.cs, y: this.oy + (Math.floor(idx / n) + 0.5) * this.cs };
  }

  /** Where the capy's feet touch the ground right now (no hop arc). */
  private capyGround(now: number): { x: number; y: number } {
    if (!this.state) return { x: 0, y: 0 };
    if (this.hop) {
      const h = this.hop;
      const t = easeInOutQuad(clamp((now - h.t0) / h.dur));
      const to = this.center(h.to);
      return { x: lerp(h.sx, to.x, t), y: lerp(h.sy, to.y + this.cs * 0.14, t) };
    }
    const c = this.center(head(this.state));
    return { x: c.x, y: c.y + this.cs * 0.14 };
  }

  private startHop(sx: number, sy: number, to: number, now: number, dur: number): void {
    const dest = this.center(to);
    if (Math.abs(dest.x - sx) > 2) this.face = dest.x > sx ? 1 : -1;
    this.hop = { sx, sy, to, t0: now, dur };
  }

  // ---- frame loop ----------------------------------------------------------

  private readonly frame = (now: number): void => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - (this.lastFrame || now)) / 1000));
    this.lastFrame = now;
    if (!this.state) return;
    const active = this.step(now, dt);
    if (!active && now - this.lastDraw < 32) return; // idle: ~30 fps
    this.lastDraw = now;
    this.draw(now);
  };

  /** Advances animation state. Returns true while something is animating. */
  private step(now: number, dt: number): boolean {
    const s = this.state as GameState;
    let active = false;

    if (this.hop && now >= this.hop.t0 + this.hop.dur) {
      this.land(now);
    }
    if (this.hop) active = true;

    // Win timeline
    const w = this.win;
    if (w && !w.done) {
      active = true;
      const t = now - w.landAt;
      const fastWin = this.reduce;
      if (t >= 0 && this.happyAt < 0) {
        this.happyAt = now;
        this.sweep = 0;
        this.splashBurst();
        synth.splash();
      }
      if (t >= 0) {
        const sweepMs = fastWin ? 350 : 700;
        this.sweep = clamp(t / sweepMs);
        const grass = s.trail.filter((i) => s.p.kind[i] === GRASS);
        const due = Math.floor(this.sweep * grass.length);
        while (w.fired < due) {
          const idx = grass[w.fired];
          this.fruitPulse.set(idx, now);
          const stride = Math.max(1, Math.ceil(grass.length / 9));
          if (w.fired % stride === 0) synth.sweepNote(Math.floor(w.fired / stride));
          const c = this.center(idx);
          this.particles.emit({
            x: c.x,
            y: c.y,
            vy: -this.cs * 0.6,
            life: 0.45,
            max: 0.45,
            size: this.cs * 0.09,
            kind: 'star',
            color: '#ffd166',
            vr: 3,
          });
          w.fired++;
        }
        if (t >= sweepMs + 20 && !w.chord) {
          w.chord = true;
          synth.winChord();
          synth.sparkle(5);
          this.confettiBurst();
        }
        if (t >= sweepMs + (fastWin ? 250 : 480)) {
          w.done = true;
          w.resolve();
        }
      }
    }

    // Idle effects: steam over an open spring, hearts for a happy capy
    this.steamClock += dt;
    const open = springOpen(s) && !isWon(s);
    if (open && this.steamClock > 0.16) {
      this.steamClock = 0;
      const c = this.center(s.p.spring);
      this.particles.emit({
        x: c.x + (Math.random() - 0.5) * this.cs * 0.4,
        y: c.y,
        vx: (Math.random() - 0.5) * this.cs * 0.15,
        vy: -this.cs * (0.5 + Math.random() * 0.3),
        life: 1.2,
        max: 1.2,
        size: this.cs * 0.1,
        grow: 2.4,
        color: '#ffffff',
        alpha: 0.5,
      });
    } else if (this.happyAt >= 0 && this.steamClock > 0.12) {
      this.steamClock = 0;
      const c = this.center(s.p.spring);
      this.particles.emit({
        x: c.x + (Math.random() - 0.5) * this.cs * 0.6,
        y: c.y,
        vy: -this.cs * 0.7,
        life: 1.3,
        max: 1.3,
        size: this.cs * 0.12,
        grow: 2.6,
        color: '#ffffff',
        alpha: 0.5,
      });
      if (Math.random() < 0.3) {
        this.particles.emit({
          x: c.x + (Math.random() - 0.5) * this.cs * 0.5,
          y: c.y - this.cs * 0.3,
          vy: -this.cs * 0.8,
          life: 1.1,
          max: 1.1,
          size: this.cs * 0.08,
          kind: 'heart',
          color: '#ff7aa2',
        });
      }
    }
    if (open || this.happyAt >= 0) active = true;

    this.particles.update(dt);
    if (this.particles.active) active = true;
    this.rings = this.rings.filter((r) => now < r.t0 + r.dur);
    if (this.rings.length) active = true;

    const prevStuck = this.stuckA;
    this.stuckA += (this.stuckTarget - this.stuckA) * Math.min(1, dt * 10);
    if (Math.abs(this.stuckA - prevStuck) > 0.001) active = true;
    if (now - this.introAt < 900) active = true;
    if (this.hint && now > this.hint.until) this.hint = null;
    if (this.hint) active = true;
    if (now - this.shakeAt < 400 || now - this.wiggleAt < 500) active = true;
    if (now - this.landAt < 300) active = true;
    if (this.fruitPulse.size) {
      for (const [k, t] of this.fruitPulse) if (now - t > 600) this.fruitPulse.delete(k);
      active = true;
    }
    return active;
  }

  private land(now: number): void {
    if (!this.hop) return;
    const to = this.hop.to;
    this.hop = null;
    this.landAt = now;
    if (!this.state) return;
    const c = this.center(to);
    const y = c.y + this.cs * 0.14;
    const count = this.reduce ? 2 : 5;
    for (let i = 0; i < count; i++) {
      const dir = i % 2 ? 1 : -1;
      this.particles.emit({
        x: c.x + dir * this.cs * 0.15,
        y,
        vx: dir * this.cs * (0.5 + Math.random() * 0.6),
        vy: -this.cs * (0.3 + Math.random() * 0.5),
        g: this.cs * 3,
        life: 0.35,
        max: 0.35,
        size: this.cs * 0.055,
        grow: 0.4,
        color: '#fff7e6',
        alpha: 0.9,
      });
    }
    if (this.state.p.kind[to] === GRASS) {
      this.rings.push({ x: c.x, y: c.y, t0: now, dur: 380, maxR: this.cs * 0.42, color: '#ff9f1c', width: this.cs * 0.05 });
    }
  }

  private splashBurst(): void {
    if (!this.state) return;
    const c = this.center(this.state.p.spring);
    const now = performance.now();
    const count = this.reduce ? 8 : 24;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = this.cs * (2 + Math.random() * 2.4);
      this.particles.emit({
        x: c.x,
        y: c.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: this.cs * 9,
        life: 0.8,
        max: 0.8,
        size: this.cs * (0.05 + Math.random() * 0.05),
        kind: 'drop',
        color: i % 3 ? '#8fdcf2' : '#ffffff',
      });
    }
    for (let k = 0; k < 3; k++) {
      this.rings.push({ x: c.x, y: c.y + this.cs * 0.1, t0: now + k * 130, dur: 800, maxR: this.cs * (0.75 + k * 0.2), color: '#ffffff', width: this.cs * 0.06 });
    }
  }

  private confettiBurst(): void {
    if (!this.state) return;
    const c = this.center(this.state.p.spring);
    const count = this.reduce ? 12 : 46;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.8;
      const sp = this.cs * (2.5 + Math.random() * 3.5);
      this.particles.emit({
        x: c.x,
        y: c.y - this.cs * 0.1,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: this.cs * 6,
        life: 1.5 + Math.random() * 0.5,
        max: 1.8,
        size: this.cs * (0.05 + Math.random() * 0.04),
        kind: i % 4 === 0 ? 'star' : 'square',
        color: CONFETTI[i % CONFETTI.length],
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 12,
      });
    }
  }

  // ---- drawing -------------------------------------------------------------

  private draw(now: number): void {
    const ctx = this.ctx;
    const s = this.state as GameState;
    const { n, kind } = s.p;
    const cs = this.cs;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);

    // Trail order lookup
    const order = new Int16Array(n * n).fill(-1);
    s.trail.forEach((idx, i) => (order[idx] = i));
    const total = Math.max(1, s.trail.length);

    // Board plate
    const pt = easeOutBack(clamp((now - this.introAt) / 420));
    ctx.save();
    ctx.translate(this.W / 2, this.H / 2);
    ctx.scale(pt, pt);
    ctx.translate(-this.W / 2, -this.H / 2);
    const pad = cs * 0.2;
    const px = this.ox - pad;
    const py = this.oy - pad;
    const pw = n * cs + pad * 2;
    ctx.fillStyle = '#cdae78';
    rr(ctx, px, py + cs * 0.12, pw, pw, cs * 0.5);
    ctx.fill();
    ctx.fillStyle = '#ead6ab';
    rr(ctx, px, py, pw, pw, cs * 0.5);
    ctx.fill();
    ctx.restore();

    // Tiles
    for (let idx = 0; idx < n * n; idx++) {
      const k = kind[idx];
      if (k === ROCK) continue;
      const r = Math.floor(idx / n);
      const c = idx % n;
      const sr = Math.floor(s.p.start / n);
      const sc = s.p.start % n;
      const delay = (Math.abs(r - sr) + Math.abs(c - sc)) * 38 + 80;
      const sc01 = easeOutBack(clamp((now - this.introAt - delay) / 340));
      if (sc01 <= 0) continue;
      this.drawTile(idx, k, s.visited[idx] === 1, order[idx], total, sc01, now);
    }

    // Trail
    this.drawTrail(s, now);

    // Stuck dim
    if (this.stuckA > 0.01) {
      ctx.fillStyle = `rgba(70,35,10,${0.15 * this.stuckA})`;
      rr(ctx, px, py, pw, pw, cs * 0.5);
      ctx.fill();
    }

    // Rings (water ripples, tangerine rings)
    for (const ring of this.rings) {
      const t = (now - ring.t0) / ring.dur;
      if (t < 0 || t > 1) continue;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (1 - t * 0.6);
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.maxR * easeOutCubic(t), ring.maxR * easeOutCubic(t) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Legal-move hints (soft pulsing dots)
    if (!isWon(s) && !this.win && !this.hop) {
      const pulse = 1 + 0.25 * Math.sin(now / 280);
      for (const idx of legalMoves(s)) {
        const c = this.center(idx);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(c.x, c.y, cs * 0.075 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Entities, depth sorted by their ground y
    const ents: { y: number; fn: () => void }[] = [];
    for (let idx = 0; idx < n * n; idx++) {
      if (kind[idx] === ROCK) {
        const y = this.center(idx).y;
        ents.push({ y, fn: () => this.drawRock(idx, now) });
      }
    }
    for (const [idx, born] of this.fruit) {
      const y = this.center(idx).y;
      ents.push({ y: y - 1, fn: () => this.drawFruit(idx, born, now) });
    }
    const g = this.capyGround(now);
    ents.push({ y: g.y, fn: () => this.drawCapyEntity(now, g) });
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.fn();

    // Hint rings
    if (this.hint) {
      const left = this.hint.until - now;
      const a = clamp(left / 400) * (0.55 + 0.45 * Math.sin(now / 160));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffc233';
      ctx.lineWidth = cs * 0.09;
      for (const idx of this.hint.cells) {
        const c = this.center(idx);
        rr(ctx, c.x - cs * 0.46, c.y - cs * 0.46, cs * 0.92, cs * 0.92, cs * 0.24);
        ctx.stroke();
      }
      ctx.restore();
    }

    this.particles.draw(ctx);
  }

  private tileColors(
    k: number,
    visited: boolean,
    ord: number,
    total: number,
  ): { top: string; side: string } {
    if (k === START) return { top: '#f7dca8', side: '#d8b57d' };
    if (k === SPRING) return { top: '#efe0bd', side: '#cdb88a' };
    if (visited) {
      const h = (this.hue + (ord / total) * 90) % 360;
      return { top: `hsl(${h} 62% 87%)`, side: `hsl(${h} 42% 72%)` };
    }
    return { top: '#b6e290', side: '#86c260' };
  }

  private drawTile(idx: number, k: number, visited: boolean, ord: number, total: number, sc: number, now: number): void {
    const ctx = this.ctx;
    const s = this.state as GameState;
    const cs = this.cs;
    const n = s.p.n;
    const g = cs * 0.07;
    const ts = cs - g * 2;
    const pressed = visited && k === GRASS;
    const th = (pressed ? 0.04 : 0.11) * cs;
    const lift = pressed ? cs * 0.06 : 0;
    const col = this.tileColors(k, visited, ord, total);
    if (k === GRASS && !visited && ((idx % n) + Math.floor(idx / n)) % 2 === 1) col.top = '#aadc84';
    const x = this.ox + (idx % n) * cs + g;
    const y = this.oy + Math.floor(idx / n) * cs + g + lift;
    let wx = 0;
    if (k === SPRING && now - this.wiggleAt < 500) wx = Math.sin((now - this.wiggleAt) / 35) * cs * 0.05 * (1 - (now - this.wiggleAt) / 500);

    ctx.save();
    ctx.translate(x + ts / 2 + wx, y + ts / 2);
    ctx.scale(sc, sc);
    ctx.translate(-ts / 2, -ts / 2);
    ctx.lineJoin = 'round';
    ctx.lineWidth = cs * 0.03;
    ctx.strokeStyle = '#6a4224';
    ctx.fillStyle = col.side;
    rr(ctx, 0, th, ts, ts, cs * 0.22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col.top;
    rr(ctx, 0, 0, ts, ts, cs * 0.22);
    ctx.fill();
    ctx.stroke();
    // light rim along the top edge
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = cs * 0.026;
    rr(ctx, cs * 0.035, cs * 0.035, ts - cs * 0.07, ts - cs * 0.07, cs * 0.19);
    ctx.stroke();

    if (k === GRASS && !visited) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#6aa646';
      ctx.lineWidth = cs * 0.034;
      for (let i = 0; i < 2; i++) {
        const tx = ts * (0.2 + hash(idx * 3 + i) * 0.6);
        const ty = ts * (0.48 + hash(idx * 7 + i + 11) * 0.38);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx - cs * 0.04, ty - cs * 0.05, tx - cs * 0.06, ty - cs * 0.1);
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, ty - cs * 0.12);
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + cs * 0.04, ty - cs * 0.05, tx + cs * 0.07, ty - cs * 0.09);
        ctx.stroke();
      }
      if (hash(idx * 13 + 5) > 0.68) {
        const fx = ts * (0.25 + hash(idx * 17) * 0.5);
        const fy = ts * (0.3 + hash(idx * 19) * 0.3);
        ctx.fillStyle = '#fff';
        ctx.lineWidth = cs * 0.014;
        ctx.strokeStyle = 'rgba(106,66,36,0.5)';
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2 + hash(idx) * 3;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(ang) * cs * 0.045, fy + Math.sin(ang) * cs * 0.045, cs * 0.034, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#ffc93c';
        ctx.beginPath();
        ctx.arc(fx, fy, cs * 0.028, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (k === START) {
      // paw print: pad plus four toes
      ctx.fillStyle = 'rgba(139,90,43,0.45)';
      const cx = ts / 2;
      const cy = ts * 0.58;
      ctx.beginPath();
      ctx.ellipse(cx, cy + cs * 0.05, cs * 0.15, cs * 0.115, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [dx, dy, rot] of [
        [-0.18, -0.03, -0.5],
        [-0.065, -0.14, -0.15],
        [0.065, -0.14, 0.15],
        [0.18, -0.03, 0.5],
      ]) {
        ctx.beginPath();
        ctx.ellipse(cx + dx * cs, cy + dy * cs, cs * 0.05, cs * 0.065, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (k === SPRING) {
      this.drawSpringWater(ts, now);
    }
    ctx.restore();
  }

  private drawSpringWater(ts: number, now: number): void {
    const ctx = this.ctx;
    const s = this.state as GameState;
    const cs = this.cs;
    const open = springOpen(s);
    ctx.save();
    ctx.translate(ts / 2, ts / 2);
    if (open) {
      const glow = 0.45 + 0.2 * Math.sin(now / 260);
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, ts * 0.85);
      gr.addColorStop(0, `rgba(255,243,176,${glow})`);
      gr.addColorStop(1, 'rgba(255,243,176,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(-ts, -ts, ts * 2, ts * 2);
    }
    const rx = ts * 0.42;
    const ry = ts * 0.33;
    ctx.lineWidth = cs * 0.028;
    ctx.strokeStyle = '#6a4224';
    // stone rim
    ctx.fillStyle = '#d5bf92';
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.03, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      ctx.fillStyle = i % 2 ? '#c2aa7a' : '#e4d2a8';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * rx * 0.9, cs * 0.03 + Math.sin(a) * ry * 0.9, cs * 0.05, cs * 0.036, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // water
    const wg = ctx.createLinearGradient(0, -ry, 0, ry);
    wg.addColorStop(0, open ? '#b4f0ff' : '#9bc0d0');
    wg.addColorStop(1, open ? '#58c3ea' : '#6f9bb0');
    ctx.fillStyle = wg;
    ctx.strokeStyle = '#2f6f93';
    ctx.lineWidth = cs * 0.02;
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.04, rx * 0.8, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.04, rx * 0.8, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.clip();
    for (let k = 0; k < 2; k++) {
      const ph = (now / 1500 + k / 2) % 1;
      ctx.globalAlpha = (1 - ph) * (open ? 0.85 : 0.45);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = cs * 0.03;
      ctx.beginPath();
      ctx.ellipse(0, cs * 0.04, rx * (0.1 + ph * 0.6), ry * (0.08 + ph * 0.5), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = open ? 0.9 : 0.5;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = cs * 0.03;
    ctx.beginPath();
    ctx.arc(-rx * 0.35, cs * 0.04 - ry * 0.12, rx * 0.28, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  }

  private drawTrail(s: GameState, now: number): void {
    if (s.trail.length < 1) return;
    const ctx = this.ctx;
    const cs = this.cs;
    const pts: { x: number; y: number }[] = s.trail.map((i) => this.center(i));
    // The head follows the capy while it hops.
    if (this.hop && pts.length >= 2) {
      const g = this.capyGround(now);
      pts[pts.length - 1] = { x: g.x, y: g.y - cs * 0.14 };
    }
    if (pts.length < 2) return;
    const total = pts.length - 1;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // shadow
    ctx.strokeStyle = 'rgba(70,40,10,0.16)';
    ctx.lineWidth = cs * 0.24;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + cs * 0.05) : ctx.moveTo(p.x, p.y + cs * 0.05)));
    ctx.stroke();
    // colour segments
    for (let i = 1; i <= total; i++) {
      const lit = this.sweep >= 0 && i / total <= this.sweep;
      const h = (this.hue + (i / total) * 90) % 360;
      ctx.strokeStyle = lit ? `hsl(${h} 90% 72%)` : `hsl(${h} 72% 60%)`;
      ctx.lineWidth = cs * (lit ? 0.24 : 0.2);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    // sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = cs * 0.06;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y - cs * 0.04) : ctx.moveTo(p.x, p.y - cs * 0.04)));
    ctx.stroke();
    ctx.restore();
  }

  private drawRock(idx: number, now: number): void {
    const ctx = this.ctx;
    const s = this.state as GameState;
    const cs = this.cs;
    const c = this.center(idx);
    const delay = (Math.abs(Math.floor(idx / s.p.n) - Math.floor(s.p.start / s.p.n)) + Math.abs((idx % s.p.n) - (s.p.start % s.p.n))) * 38 + 80;
    const sc = easeOutBack(clamp((now - this.introAt - delay) / 360));
    if (sc <= 0) return;
    const j = (i: number): number => (hash(idx * 5 + i) - 0.5) * 0.06;
    const base: [number, number][] = [
      [-0.37, 0.12],
      [-0.31, -0.13],
      [-0.12, -0.3],
      [0.14, -0.31],
      [0.33, -0.13],
      [0.38, 0.12],
      [0.2, 0.25],
      [-0.2, 0.26],
    ];
    const pts = base.map(([x, y], i) => [(x + j(i)) * cs, (y + j(i + 9)) * cs] as [number, number]);
    const poly = (list: [number, number][]): void => {
      ctx.beginPath();
      list.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(c.x, c.y + cs * 0.1);
    ctx.scale(sc, sc);
    ctx.fillStyle = 'rgba(70,40,10,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, cs * 0.2, cs * 0.42, cs * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = cs * 0.034;
    ctx.strokeStyle = '#4d4137';
    ctx.fillStyle = '#a49e95';
    poly(pts);
    ctx.fill();
    // lit top-left facet, shaded right facet
    ctx.fillStyle = '#cdc7bd';
    poly([pts[1], pts[2], pts[3], [cs * 0.05, -cs * 0.06], [-cs * 0.2, -cs * 0.02]]);
    ctx.fill();
    ctx.fillStyle = '#7f7970';
    poly([pts[4], pts[5], pts[6], [cs * 0.02, cs * 0.25], [cs * 0.15, -cs * 0.05]]);
    ctx.fill();
    poly(pts);
    ctx.stroke();
    ctx.lineWidth = cs * 0.022;
    ctx.beginPath();
    ctx.moveTo(-cs * 0.2, -cs * 0.02);
    ctx.lineTo(cs * 0.05, -cs * 0.06);
    ctx.lineTo(cs * 0.15, -cs * 0.05);
    ctx.stroke();
    // moss and a glint
    ctx.fillStyle = '#7dbd57';
    ctx.beginPath();
    ctx.ellipse(-cs * 0.1, -cs * 0.25, cs * 0.1, cs * 0.045, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-cs * 0.2, -cs * 0.12, cs * 0.05, cs * 0.025, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawFruit(idx: number, born: number, now: number): void {
    const age = now - born;
    if (age < 0) return;
    const ctx = this.ctx;
    const cs = this.cs;
    const c = this.center(idx);
    const pop = easeOutBack(clamp(age / 300));
    const pulseT = this.fruitPulse.get(idx);
    const pulse = pulseT !== undefined ? Math.sin(clamp((now - pulseT) / 500) * Math.PI) * 0.45 : 0;
    const bounce = age < 300 ? -Math.sin((age / 300) * Math.PI) * cs * 0.14 : 0;
    const r = cs * 0.17 * pop * (1 + pulse);
    if (r <= 0) return;
    ctx.save();
    ctx.translate(c.x, c.y + cs * 0.04 + bounce - pulse * cs * 0.06);
    ctx.fillStyle = 'rgba(70,40,10,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.95, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // body
    const gr = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.2);
    gr.addColorStop(0, '#ffb64a');
    gr.addColorStop(1, '#f2790b');
    ctx.fillStyle = gr;
    ctx.strokeStyle = '#7a3a05';
    ctx.lineWidth = r * 0.15;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // navel, glint, rind speckles
    ctx.fillStyle = '#c4600a';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.82, r * 0.17, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, -r * 0.34, r * 0.26, r * 0.14, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,70,0,0.28)';
    for (const [dx, dy] of [[0.35, 0.3], [0.1, 0.55], [0.5, -0.1], [-0.2, 0.35]]) {
      ctx.beginPath();
      ctx.arc(r * dx, r * dy, r * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    // leaf with a midrib
    ctx.fillStyle = '#5ab552';
    ctx.strokeStyle = '#2f6b2d';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -r * 0.88);
    ctx.quadraticCurveTo(r * 0.5, -r * 1.7, r * 1.15, -r * 1.2);
    ctx.quadraticCurveTo(r * 0.7, -r * 0.75, r * 0.04, -r * 0.88);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -r * 0.9);
    ctx.quadraticCurveTo(r * 0.55, -r * 1.15, r * 0.95, -r * 1.2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCapyEntity(now: number, g: { x: number; y: number }): void {
    const s = this.state as GameState;
    const cs = this.cs;
    let x = g.x;
    let y = g.y;
    let sx = 1;
    let sy = 1;
    let arc = 0;
    if (this.hop) {
      const p = clamp((now - this.hop.t0) / this.hop.dur);
      arc = Math.sin(p * Math.PI) * cs * 0.34;
      sx = 1 - 0.1 * Math.sin(p * Math.PI);
      sy = 1 + 0.16 * Math.sin(p * Math.PI);
    } else {
      const age = now - this.landAt;
      if (age < 320) {
        const sp = Math.exp(-age / 75) * Math.cos(age / 26);
        sx = 1 + 0.2 * sp;
        sy = 1 - 0.2 * sp;
      } else {
        const br = Math.sin(now / 420) * 0.015;
        sy = 1 + br;
        sx = 1 - br * 0.6;
      }
    }
    const sk = now - this.shakeAt;
    if (sk < 400) x += Math.sin(sk / 28) * cs * 0.06 * (1 - sk / 400);

    const happy = this.happyAt >= 0;
    let sink = 0;
    if (happy) sink = easeOutCubic(clamp((now - this.happyAt) / 500)) * cs * 0.16;
    y += sink;

    // ground shadow
    const ctx = this.ctx;
    if (!happy) {
      ctx.fillStyle = `rgba(70,40,10,${0.22 - arc / cs * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(x, g.y + cs * 0.04, cs * 0.34 * (1 - arc / cs * 0.5), cs * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const mood: 'idle' | 'happy' | 'worried' = happy ? 'happy' : this.stuckA > 0.5 ? 'worried' : 'idle';
    ctx.save();
    if (happy) {
      ctx.beginPath();
      ctx.rect(0, 0, this.W, g.y + cs * 0.02);
      ctx.clip();
    }
    drawCapy(this.ctx, x, y - arc, cs * 0.95, this.face, sx, sy, mood, now);
    ctx.restore();
    if (happy) {
      // translucent water in front of the capy
      ctx.save();
      ctx.fillStyle = 'rgba(143,220,242,0.62)';
      ctx.beginPath();
      ctx.ellipse(x, g.y + cs * 0.05, cs * 0.42, cs * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = cs * 0.03;
      ctx.stroke();
      ctx.restore();
    }
    void s;
  }
}
