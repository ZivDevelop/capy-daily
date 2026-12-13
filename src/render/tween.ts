export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export const easeInOutQuad = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export type ParticleKind = 'circle' | 'star' | 'heart' | 'drop' | 'square';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number; // gravity (px/s^2)
  life: number; // seconds left
  max: number;
  size: number;
  grow: number; // size multiplier at end of life
  color: string;
  kind: ParticleKind;
  rot: number;
  vr: number;
  alpha: number;
}

export type ParticleInit = Pick<Particle, 'x' | 'y'> & Partial<Omit<Particle, 'x' | 'y'>>;

export class Particles {
  list: Particle[] = [];

  emit(p: ParticleInit): void {
    if (this.list.length > 400) return;
    this.list.push({
      vx: 0,
      vy: 0,
      g: 0,
      life: 0.6,
      max: p.life ?? 0.6,
      size: 4,
      grow: 1,
      color: '#fff',
      kind: 'circle',
      rot: 0,
      vr: 0,
      alpha: 1,
      ...p,
    });
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  get active(): boolean {
    return this.list.length > 0;
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const t = 1 - p.life / p.max; // 0 -> 1
      const size = p.size * lerp(1, p.grow, t);
      const a = p.alpha * (t < 0.15 ? t / 0.15 : 1 - Math.pow((t - 0.15) / 0.85, 1.6));
      if (a <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      switch (p.kind) {
        case 'circle':
          ctx.beginPath();
          ctx.arc(0, 0, size, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'drop':
          ctx.beginPath();
          ctx.ellipse(0, 0, size * 0.7, size, 0, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'square':
          ctx.fillRect(-size, -size * 0.5, size * 2, size);
          break;
        case 'star': {
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const r = i % 2 === 0 ? size : size * 0.45;
            const ang = (Math.PI / 5) * i - Math.PI / 2;
            ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          }
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'heart': {
          const s = size;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.9);
          ctx.bezierCurveTo(-s * 1.6, -s * 0.2, -s * 0.6, -s * 1.3, 0, -s * 0.4);
          ctx.bezierCurveTo(s * 0.6, -s * 1.3, s * 1.6, -s * 0.2, 0, s * 0.9);
          ctx.fill();
          break;
        }
      }
      ctx.restore();
    }
  }
}
