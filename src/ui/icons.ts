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

/** The chibi capybara mascot as inline SVG, same design as the canvas sprite. */
export function capySvg(mood: 'idle' | 'happy' = 'idle', cls = ''): string {
  const O = '#5b3519';
  const eyes =
    mood === 'happy'
      ? `<path d="M0.105 -0.478A0.045 0.045 0 0 1 0.195 -0.478M0.292 -0.498A0.04 0.04 0 0 1 0.372 -0.498" fill="none"/>`
      : `<ellipse cx="0.15" cy="-0.49" rx="0.05" ry="0.066" fill="#2a170a" stroke="none"/><circle cx="0.136" cy="-0.512" r="0.02" fill="#fff" stroke="none"/><circle cx="0.166" cy="-0.468" r="0.01" fill="#fff" stroke="none"/><ellipse cx="0.33" cy="-0.51" rx="0.044" ry="0.058" fill="#2a170a" stroke="none"/><circle cx="0.318" cy="-0.53" r="0.018" fill="#fff" stroke="none"/><circle cx="0.344" cy="-0.49" r="0.009" fill="#fff" stroke="none"/>`;
  const mouth =
    mood === 'happy'
      ? `<path d="M0.365 -0.345A0.045 0.04 0 0 0 0.455 -0.345Z" fill="#7d2f2f"/>`
      : `<path d="M0.36 -0.345Q0.4 -0.3 0.44 -0.345" fill="none"/>`;
  return `<svg class="capy-svg ${cls}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <ellipse cx="52" cy="94" rx="34" ry="4.5" fill="rgba(70,40,10,.16)"/>
    <g transform="translate(42 92) scale(100)" stroke="${O}" stroke-width="0.034" stroke-linejoin="round" stroke-linecap="round">
      <rect x="-0.26" y="-0.17" width="0.12" height="0.18" rx="0.055" fill="#a96e3b"/>
      <rect x="0.11" y="-0.17" width="0.12" height="0.18" rx="0.055" fill="#a96e3b"/>
      <ellipse cx="-0.05" cy="-0.25" rx="0.31" ry="0.2" fill="#cf9358"/>
      <ellipse cx="-0.04" cy="-0.17" rx="0.21" ry="0.085" fill="#efc994" stroke="none"/>
      <rect x="-0.37" y="-0.17" width="0.12" height="0.18" rx="0.055" fill="#cf9358"/>
      <rect x="0.01" y="-0.17" width="0.12" height="0.18" rx="0.055" fill="#cf9358"/>
      <ellipse cx="0.27" cy="-0.71" rx="0.058" ry="0.064" fill="#a96e3b"/>
      <ellipse cx="0.14" cy="-0.47" rx="0.34" ry="0.27" fill="#cf9358"/>
      <ellipse cx="-0.01" cy="-0.7" rx="0.07" ry="0.076" fill="#cf9358"/>
      <ellipse cx="-0.006" cy="-0.694" rx="0.035" ry="0.04" fill="#eaa58c" stroke="none"/>
      <ellipse cx="0.38" cy="-0.4" rx="0.15" ry="0.115" fill="#f3d6aa"/>
      <ellipse cx="0.5" cy="-0.45" rx="0.034" ry="0.025" fill="${O}" stroke="none"/>
      <ellipse cx="0.1" cy="-0.35" rx="0.06" ry="0.036" fill="rgba(255,105,105,.45)" stroke="none"/>
      ${eyes}${mouth}
      <ellipse cx="0.16" cy="-0.77" rx="0.1" ry="0.092" fill="#f7931e"/>
      <ellipse cx="0.125" cy="-0.805" rx="0.03" ry="0.017" fill="rgba(255,255,255,.65)" stroke="none" transform="rotate(-34 0.125 -0.805)"/>
      <ellipse cx="0.19" cy="-0.87" rx="0.05" ry="0.022" fill="#56b45a" transform="rotate(-29 0.19 -0.87)"/>
    </g>
  </svg>`;
}
