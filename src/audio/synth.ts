/**
 * Sample-based audio. Every file is CC0 (see CREDITS.md): Kenney Interface Sounds,
 * rubberduck water SFX, cogitollc pop sounds, MintoDog "Cozy Puzzle" music.
 * The AudioContext is created on the first user gesture (browser autoplay rules).
 * Music streams through <audio> elements so the 2-minute loop never sits decoded in memory.
 */

const SEMI = [0, 2, 4, 7, 9, 12, 14, 16]; // major pentatonic over ~1.6 octaves
const rate = (semi: number): number => Math.pow(2, semi / 12);

const url = (f: string): string => `${import.meta.env.BASE_URL}audio/${f}.mp3`;

const SFX: Record<string, string> = {
  pluck: 'kenney_pluck_002',
  pluckSoft: 'kenney_pluck_001',
  drop: 'kenney_drop_004',
  pop: 'pop_pop3',
  pop2: 'pop_pop1',
  pop3: 'pop_pop4',
  back: 'kenney_back_001',
  restart: 'kenney_minimize_006',
  bong: 'kenney_bong_001',
  bump: 'kenney_error_007',
  glass: 'kenney_glass_001',
  glassHi: 'kenney_glass_003',
  glassTiny: 'kenney_glass_006',
  confirm: 'kenney_confirmation_002',
  question: 'kenney_question_003',
  click: 'kenney_click_001',
  tick: 'kenney_tick_001',
  open: 'kenney_open_001',
  whoosh: 'kenney_maximize_004',
  toggle: 'kenney_toggle_001',
  splash: 'water_splash_03',
  splash2: 'water_splash_14',
  bubble: 'water_bubble_03',
  bubble2: 'water_bubble_02',
  jingle: 'jingle_clear',
};

type Track = 'title' | 'game' | 'off';
const TRACK_FILE: Record<Exclude<Track, 'off'>, string> = { title: 'music_title', game: 'music_ingame' };
const MUSIC_LEVEL = 0.3;
const MUSIC_DUCKED = 0.07;

interface PlayOpts {
  rate?: number;
  gain?: number;
  at?: number;
}

class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = false;
  private muted = false;
  private ducked = false;
  private want: Track = 'off';
  private musicLevel = MUSIC_LEVEL;
  private els = new Map<string, { el: HTMLAudioElement; gain: GainNode }>();
  private current: string | null = null;
  private hidden = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        this.syncMusic();
      });
    }
  }

  /** Call from a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 20;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.25;
      this.master = this.ctx.createGain();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicLevel;
      this.musicBus.connect(this.master);
      this.applyGain();
      void this.loadAll();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.syncMusic();
  }

  private async loadAll(): Promise<void> {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const ctx = this.ctx;
    await Promise.all(
      Object.entries(SFX).map(async ([key, file]) => {
        try {
          const res = await fetch(url(file));
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(key, buf);
        } catch {
          /* a missing sound must never break the game */
        }
      }),
    );
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyGain();
    this.syncMusic();
  }

  /** Silences everything while an ad plays. */
  setDucked(d: boolean): void {
    this.ducked = d;
    this.applyGain();
    this.syncMusic();
  }

  private applyGain(): void {
    if (!this.ctx || !this.master) return;
    const target = this.muted || this.ducked ? 0 : 0.95;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  private get ready(): boolean {
    return !!this.ctx && !!this.master && this.ctx.state === 'running' && !this.muted && !this.ducked;
  }

  private play(key: string, o: PlayOpts = {}): void {
    if (!this.ready || !this.ctx || !this.master) return;
    const buf = this.buffers.get(key);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.value = o.gain ?? 1;
    src.connect(g);
    g.connect(this.master);
    src.start(this.ctx.currentTime + (o.at ?? 0));
  }

  // ---- music ----

  /** Which loop should play: the cozy title track, the in-game track, or none. */
  music(track: Track): void {
    this.want = track;
    this.syncMusic();
  }

  private ensureEl(track: Exclude<Track, 'off'>): { el: HTMLAudioElement; gain: GainNode } | null {
    if (!this.ctx || !this.musicBus) return null;
    const have = this.els.get(track);
    if (have) return have;
    const el = new Audio(url(TRACK_FILE[track]));
    el.loop = true;
    el.preload = 'auto';
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(gain);
    gain.connect(this.musicBus);
    const entry = { el, gain };
    this.els.set(track, entry);
    return entry;
  }

  private syncMusic(): void {
    if (!this.ctx) return;
    const silent = this.muted || this.ducked || this.hidden || this.ctx.state !== 'running';
    const t = this.ctx.currentTime;
    for (const [name, e] of this.els) {
      const on = !silent && this.want === name;
      e.gain.gain.cancelScheduledValues(t);
      e.gain.gain.setTargetAtTime(on ? 1 : 0, t, on ? 0.6 : 0.35);
      if (!on && !e.el.paused) {
        const el = e.el;
        window.setTimeout(() => {
          if (this.want !== name || this.muted || this.ducked || this.hidden) el.pause();
        }, 1600);
      }
    }
    if (silent || this.want === 'off') return;
    const e = this.ensureEl(this.want);
    if (!e) return;
    if (this.current !== this.want) this.current = this.want;
    if (e.el.paused) void e.el.play().catch(() => undefined);
    e.gain.gain.cancelScheduledValues(t);
    e.gain.gain.setTargetAtTime(1, t, 0.6);
  }

  private duckMusic(ms: number): void {
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(MUSIC_DUCKED, t, 0.15);
    this.musicBus.gain.setTargetAtTime(this.musicLevel, t + ms / 1000, 0.8);
  }

  // ---- gameplay sounds ----

  /** A real pluck whose pitch climbs the pentatonic scale with every step. */
  hop(step: number): void {
    const semi = SEMI[((step % SEMI.length) + SEMI.length) % SEMI.length];
    this.play('pluck', { rate: rate(semi - 2), gain: 0.85 });
    this.play('drop', { rate: 1.05, gain: 0.22, at: 0.06 });
  }

  /** Tangerine pop. */
  pop(): void {
    const k = ['pop', 'pop2', 'pop3'][Math.floor(Math.random() * 3)];
    this.play(k, { rate: 0.95 + Math.random() * 0.2, gain: 0.5, at: 0.07 });
  }

  undo(): void {
    this.play('back', { gain: 0.8 });
  }

  restart(): void {
    this.play('restart', { gain: 0.8 });
  }

  /** Soft "bonk" when stuck. */
  bonk(): void {
    this.play('bong', { rate: 0.8, gain: 0.9 });
  }

  /** Invalid tap: a tiny dull knock. */
  bump(): void {
    this.play('bump', { rate: 0.9, gain: 0.35 });
  }

  /** The spring opens: glass chime plus a bubble. */
  springReady(): void {
    this.play('glass', { gain: 0.7 });
    this.play('bubble2', { gain: 0.8, at: 0.12 });
    this.play('confirm', { gain: 0.45, at: 0.2 });
  }

  /** One note of the win run. `i` climbs the scale. */
  sweepNote(i: number): void {
    const semi = SEMI[i % SEMI.length] + 12 * Math.floor(i / SEMI.length);
    this.play('glassHi', { rate: rate(semi - 5), gain: 0.5 });
  }

  /** Capy plops into the hot spring. */
  splash(): void {
    this.play('splash', { gain: 0.95 });
    this.play('splash2', { gain: 0.5, at: 0.08, rate: 1.1 });
    this.play('bubble', { gain: 0.6, at: 0.3 });
  }

  /** The win jingle; music ducks underneath. */
  winChord(): void {
    this.duckMusic(5200);
    this.play('jingle', { gain: 0.9 });
  }

  /** Little sparkle right after the splash. */
  sparkle(n: number): void {
    for (let i = 0; i < n; i++) {
      this.play('glassTiny', { rate: rate(SEMI[(i * 3) % 8] + 7), gain: 0.28, at: 0.1 + i * 0.09 });
    }
  }

  hint(): void {
    this.play('question', { gain: 0.7 });
  }

  click(): void {
    this.play('click', { gain: 0.65 });
  }

  whoosh(): void {
    this.play('whoosh', { gain: 0.35 });
  }

  /** Result-card count-up tick; `p` is 0..1 progress for a rising pitch. */
  tick(p: number): void {
    this.play('tick', { rate: 0.9 + p * 0.7, gain: 0.5 });
  }
}

export const synth = new Synth();
