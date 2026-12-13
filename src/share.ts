export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export interface ShareInfo {
  title: string; // "Capy Daily #42" or "Capy Practice Easy #12"
  n: number;
  time: number;
  undos: number;
  hints: number;
  streak?: number;
}

/** Spoiler-free result text, in the exact format from the brief. */
export function shareText(i: ShareInfo): string {
  const lines = [i.title, `${i.n}×${i.n} · Time ${formatTime(i.time)} · Undos ${i.undos} · Hints ${i.hints}`];
  if (i.streak && i.streak > 0) lines.push(`Streak ${i.streak}`);
  return lines.join('\n');
}

/** Copies text. Resolves false when the clipboard is unavailable (caller shows a fallback box). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
