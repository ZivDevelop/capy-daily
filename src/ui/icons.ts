import { capyDataUrl } from '../render/capy';

const OUT = '#5b3519';

/** Single-colour UI glyph: takes the text colour, chunky round strokes. */
const line = (inner: string): string =>
  `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

/** Illustrated sticker icon: dark outline, flat colour fills. */
const art = (inner: string): string =>
  `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" stroke="${OUT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const icons = {
  // ---- glyphs that follow the text colour ----
  back: line('<path d="M19 6l-10 10 10 10"/>'),
  close: line('<path d="M8 8l16 16M24 8L8 24"/>'),
  menu: line('<path d="M6 9h20M6 16h20M6 23h20"/>'),
  undo: line('<path d="M11 6L5 12l6 6"/><path d="M6 12h13a7 7 0 010 14h-7"/>'),
  restart: line('<path d="M26 16a10 10 0 11-3.2-7.4"/><path d="M26 4.5v6.5h-6.5"/>'),
  share: line('<path d="M16 21V5M10 11l6-6 6 6"/><path d="M6 17v7a3 3 0 003 3h14a3 3 0 003-3v-7"/>'),
  help: line('<circle cx="16" cy="16" r="12"/><path d="M12.4 12.6a3.8 3.8 0 117 2.1c-1.6 1.1-3.4 1.9-3.4 4.2"/><circle cx="16" cy="24" r="1" fill="currentColor"/>'),
  soundOn: line('<path d="M5 12v8h5l7 6V6l-7 6z" fill="currentColor"/><path d="M22 11a7 7 0 010 10M26 7a12 12 0 010 18"/>'),
  soundOff: line('<path d="M5 12v8h5l7 6V6l-7 6z" fill="currentColor"/><path d="M23 12l7 8M30 12l-7 8"/>'),
  next: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="M10 6l16 10-16 10z"/></svg>`,
  check: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" stroke="#3f9d3a" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 17l7 7L26 9"/></svg>`,

  // ---- illustrated icons ----
  tangerine: art(
    `<path d="M16 8.6c-.2-2 .4-3.6 1.6-4.8" stroke-width="2.4"/>
     <ellipse cx="16" cy="18.6" rx="11.2" ry="10.2" fill="#f7931e"/>
     <path d="M16.6 9.4c2.4-3.8 6.8-4 9.4-2.2-1.6 3.6-6 4.8-9.4 2.2z" fill="#56b45a"/>
     <path d="M19 8.6c1.8-.2 3.2-.8 4.4-1.6" stroke-width="1.4"/>
     <ellipse cx="11" cy="14.4" rx="3.2" ry="1.8" transform="rotate(-38 11 14.4)" fill="#fff" stroke="none" opacity=".7"/>`,
  ),
  timer: art(
    `<rect x="12" y="2.8" width="8" height="4" rx="1.6" fill="#e8a33a"/>
     <path d="M16 6.8v2.2"/>
     <path d="M25.6 8l2.2-2.2" stroke-width="2.8"/>
     <circle cx="16" cy="18.4" r="11" fill="#fff8e8"/>
     <path d="M16 18.4v-7M16 18.4l4.8 3"/>
     <circle cx="16" cy="18.4" r="1.6" fill="${OUT}" stroke="none"/>`,
  ),
  bulb: art(
    `<path d="M16 2.8a9.4 9.4 0 00-5.2 17.2V23h10.4v-3A9.4 9.4 0 0016 2.8z" fill="#ffd95a"/>
     <rect x="11" y="23" width="10" height="4.6" rx="2" fill="#d2c9b9"/>
     <path d="M13.6 30.4h4.8"/>
     <path d="M11.4 11a5.2 5.2 0 013.2-3.6" stroke="#fff" stroke-width="2" opacity=".85"/>`,
  ),
  flame: art(
    `<path d="M16 2.8c.6 6.2 8.4 8.2 8.4 16.2a8.4 8.4 0 01-16.8 0c0-4.6 3.4-6 4.6-10.6 1.2 1.6 1.6.8 3.8-5.6z" fill="#ff7a2e"/>
     <path d="M16 17c1.8 2.6 4 3.6 4 6.4a4 4 0 01-8 0c0-2.6 3-3.6 4-6.4z" fill="#ffd34d" stroke-width="1.8"/>`,
  ),
  ad: art(
    `<rect x="3" y="6.5" width="26" height="19" rx="4.4" fill="#7f72ee"/>
     <path d="M13.2 11.6l8.4 4.4-8.4 4.4z" fill="#fff" stroke-width="1.8"/>
     <circle cx="6.6" cy="10" r=".9" fill="#fff" stroke="none"/><circle cx="6.6" cy="22" r=".9" fill="#fff" stroke="none"/>
     <circle cx="25.4" cy="10" r=".9" fill="#fff" stroke="none"/><circle cx="25.4" cy="22" r=".9" fill="#fff" stroke="none"/>`,
  ),
  spring: art(
    `<path d="M10.6 14c-2.4-2.4 2.4-3.6 0-6.8M16 12.6c-2.4-2.4 2.4-3.8 0-7.4M21.4 14c-2.4-2.4 2.4-3.6 0-6.8" stroke="#8fb6c9" stroke-width="2.4"/>
     <ellipse cx="16" cy="22.4" rx="13" ry="6.8" fill="#e6d3a8"/>
     <ellipse cx="16" cy="21.8" rx="9.6" ry="4.6" fill="#7fd3ee"/>
     <path d="M11.6 21.6c1.6-1 3-1 4.4 0M17.6 22.8c1.2-.6 2.4-.6 3.6 0" stroke="#fff" stroke-width="1.6"/>`,
  ),
  grass: art(
    `<rect x="4" y="8" width="24" height="20" rx="6" fill="#86c260"/>
     <rect x="4" y="4" width="24" height="21" rx="6" fill="#b6e290"/>
     <path d="M11 20l-1-5M11 20l2-4.4M21 15.6l-1-4.4M21 15.6l2-3.8M16 22.6l-.8-3.6M16 22.6l1.8-3.2" stroke="#6faa4a" stroke-width="2"/>`,
  ),
  lock: art(
    `<path d="M10.4 14v-3.6a5.6 5.6 0 0111.2 0V14" stroke-width="3"/>
     <rect x="6" y="13.6" width="20" height="14.4" rx="4.2" fill="#f4b93d"/>
     <circle cx="16" cy="20" r="2.2" fill="${OUT}" stroke="none"/><path d="M16 21v3.6" stroke-width="2.4"/>`,
  ),
  calendar: art(
    `<rect x="4" y="6" width="24" height="22" rx="5" fill="#fff8e8"/>
     <path d="M4 11.4A5.4 5.4 0 019.4 6h13.2A5.4 5.4 0 0128 11.4V15H4z" fill="#ff7a5c"/>
     <path d="M10.6 3v6M21.4 3v6" stroke-width="3"/>
     <circle cx="10.6" cy="21" r="1.5" fill="${OUT}" stroke="none"/><circle cx="16" cy="21" r="1.5" fill="${OUT}" stroke="none"/><circle cx="21.4" cy="21" r="1.5" fill="${OUT}" stroke="none"/>`,
  ),
};

/** Wraps an icon for inline use inside text. */
export const inline = (svg: string): string => `<span class="i">${svg}</span>`;

/** The mascot as an image drawn by the same routine as the board sprite. */
export function capySvg(mood: 'idle' | 'happy' = 'idle', cls = ''): string {
  return `<img class="capy-svg ${cls}" src="${capyDataUrl(mood)}" alt="" draggable="false" />`;
}
