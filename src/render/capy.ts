/**
 * The mascot: a chubby capybara in sunglasses, a black hoodie and a gold crown chain.
 * One drawing routine serves the board sprite and the menu mascot (see icons.ts),
 * so the two can never drift apart.
 * Origin is the middle of the feet; the sprite faces +x and is flipped by `face`.
 */

export type CapyMood = 'idle' | 'happy' | 'worried';

const OUT = '#4a2c14';
const FUR = '#d09152';
const FUR_L = '#e6b374';
const FUR_D = '#a56a33';
const SKIN = '#93806f';
const PAW = '#6f5646';
const BLACK = '#25252b';
const BLACK_L = '#3b3b45';
const GOLD = '#f6bb3b';

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawCapy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  u: number,
  face: number,
  sx: number,
  sy: number,
  mood: CapyMood,
  now: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * sx, sy);
  ctx.scale(0.88, 0.88);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.03 * u;
  ctx.strokeStyle = OUT;

  const el = (cx: number, cy: number, rx: number, ry: number, fill: string, line = true): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(cx * u, cy * u, rx * u, ry * u, 0, 0, Math.PI * 2);
    ctx.fill();
    if (line) ctx.stroke();
  };
  const box = (bx: number, by: number, w: number, h: number, r: number, fill: string, line = true): void => {
    ctx.fillStyle = fill;
    rrect(ctx, bx * u, by * u, w * u, h * u, r * u);
    ctx.fill();
    if (line) ctx.stroke();
  };
  const seg = (x1: number, y1: number, x2: number, y2: number): void => {
    ctx.beginPath();
    ctx.moveTo(x1 * u, y1 * u);
    ctx.lineTo(x2 * u, y2 * u);
    ctx.stroke();
  };

  // seated pear body with little hind feet
  box(-0.4, -0.09, 0.17, 0.1, 0.05, PAW);
  box(0.23, -0.09, 0.17, 0.1, 0.05, PAW);
  el(0, -0.27, 0.41, 0.29, FUR);
  el(0, -0.1, 0.28, 0.08, FUR_L, false);
  // dark front paws, hoodie hood, torso, short sleeves
  box(-0.29, -0.27, 0.13, 0.28, 0.055, PAW);
  box(0.17, -0.27, 0.13, 0.28, 0.055, PAW);
  el(0.01, -0.55, 0.37, 0.12, BLACK_L);
  el(0.01, -0.37, 0.29, 0.22, BLACK);
  box(-0.37, -0.5, 0.2, 0.24, 0.07, BLACK);
  box(0.17, -0.5, 0.2, 0.24, 0.07, BLACK);
  // crown logo on the sleeve
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 0.014 * u;
  ctx.beginPath();
  ctx.arc(0.27 * u, -0.36 * u, 0.04 * u, Math.PI * 1.05, Math.PI * 2.1);
  ctx.stroke();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.03 * u;
  // ears sit behind the head
  ctx.save();
  ctx.translate(-0.28 * u, -0.95 * u);
  ctx.rotate(Math.sin(now / 700) * 0.06);
  el(0, 0, 0.048, 0.052, FUR_D);
  el(0.003, 0.006, 0.022, 0.026, '#cf8d78', false);
  ctx.restore();
  el(0.33, -0.95, 0.045, 0.05, FUR_D);
  // wide blocky head
  box(-0.34, -1.03, 0.7, 0.58, 0.22, FUR);
  box(-0.26, -0.62, 0.56, 0.14, 0.07, FUR_L, false);
  // big dark muzzle, nose, mouth
  box(-0.08, -0.82, 0.4, 0.29, 0.13, SKIN);
  el(0.12, -0.76, 0.08, 0.048, '#2b211c', false);
  el(0.1, -0.775, 0.02, 0.01, 'rgba(255,255,255,0.45)', false);
  ctx.lineWidth = 0.022 * u;
  if (mood === 'happy') {
    ctx.fillStyle = '#7a2e2e';
    ctx.beginPath();
    ctx.ellipse(0.12 * u, -0.64 * u, 0.06 * u, 0.045 * u, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'worried') {
    ctx.beginPath();
    ctx.moveTo(0.05 * u, -0.6 * u);
    ctx.quadraticCurveTo(0.12 * u, -0.65 * u, 0.19 * u, -0.6 * u);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0.06 * u, -0.645 * u);
    ctx.quadraticCurveTo(0.12 * u, -0.6 * u, 0.18 * u, -0.645 * u);
    ctx.stroke();
  }
  ctx.lineWidth = 0.03 * u;

  // worried: the shades slip down and wide eyes peek out
  const slip = mood === 'worried' ? 0.08 : 0;
  if (mood === 'worried') {
    el(-0.14, -0.9, 0.055, 0.065, '#fff');
    el(0.17, -0.9, 0.055, 0.065, '#fff');
    el(-0.125, -0.89, 0.026, 0.03, '#1d140d', false);
    el(0.185, -0.89, 0.026, 0.03, '#1d140d', false);
    el(-0.3, -0.78 + Math.sin(now / 180) * 0.012, 0.028, 0.045, '#8fdcf2', false);
  }
  // wayfarer sunglasses
  seg(-0.29, -0.85 + slip, -0.34, -0.87 + slip);
  box(-0.29, -0.96 + slip, 0.29, 0.16, 0.055, BLACK);
  box(0.04, -0.96 + slip, 0.29, 0.16, 0.055, BLACK);
  seg(0.0, -0.87 + slip, 0.04, -0.87 + slip);
  seg(0.33, -0.86 + slip, 0.37, -0.88 + slip);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.016 * u;
  seg(-0.22, -0.88 + slip, -0.16, -0.91 + slip);
  seg(0.1, -0.88 + slip, 0.16, -0.91 + slip);
  ctx.strokeStyle = OUT;

  // gold chain with a crown pendant
  ctx.beginPath();
  ctx.moveTo(-0.2 * u, -0.5 * u);
  ctx.quadraticCurveTo(0.01 * u, -0.17 * u, 0.22 * u, -0.5 * u);
  ctx.lineWidth = 0.056 * u;
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 0.028 * u;
  ctx.stroke();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.022 * u;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(-0.035 * u, -0.27 * u);
  ctx.lineTo(-0.035 * u, -0.35 * u);
  ctx.lineTo(-0.012 * u, -0.32 * u);
  ctx.lineTo(0.01 * u, -0.37 * u);
  ctx.lineTo(0.032 * u, -0.32 * u);
  ctx.lineTo(0.055 * u, -0.35 * u);
  ctx.lineTo(0.055 * u, -0.27 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const cache = new Map<string, string>();

/** The mascot rendered once to a PNG data URL for menus and cards. */
export function capyDataUrl(mood: CapyMood): string {
  const hit = cache.get(mood);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 340;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  drawCapy(ctx, 190, 320, 320, 1, 1, 1, mood, 0);
  const url = c.toDataURL('image/png');
  cache.set(mood, url);
  return url;
}
