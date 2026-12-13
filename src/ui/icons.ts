import { capyDataUrl } from '../render/capy';

const svg = (inner: string, vb = '0 0 24 24'): string =>
  `<svg viewBox="${vb}" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const icons = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  undo: svg('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12" transform="translate(0 -6)"/>'),
  restart: svg('<path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 4v5h-5"/>'),
  menu: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 114 2c-.9.6-1.6 1.1-1.6 2.2"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>'),
  soundOn: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/>'),
  soundOff: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  play: svg('<path d="M8 5v14l11-7z" fill="currentColor"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  share: svg('<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/>'),
};

/** The mascot as an image drawn by the same routine as the board sprite. */
export function capySvg(mood: 'idle' | 'happy' = 'idle', cls = ''): string {
  return `<img class="capy-svg ${cls}" src="${capyDataUrl(mood)}" alt="" draggable="false" />`;
}
