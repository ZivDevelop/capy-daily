/** Analytics stub: console + in-memory ring buffer. No network calls. */

export type Props = Record<string, string | number>;

export interface AnalyticsEvent {
  event: string;
  props: Props;
  t: number;
}

const buffer: AnalyticsEvent[] = [];

export function track(event: string, props: Props = {}): void {
  buffer.push({ event, props, t: Date.now() });
  if (buffer.length > 500) buffer.shift();
  console.log('[analytics]', event, props);
}

export function recentEvents(): readonly AnalyticsEvent[] {
  return buffer;
}
