import { synth } from '../audio/synth';
import { LAUNCH, PRACTICE, PRACTICE_META, archiveDates, dailyFor, dayNumber, findPuzzle, today, utcToday } from '../daily';
import { Game, type GameHooks, type Hud, type PlayConfig, type WinResult } from '../game';
import { showMidgame, showRewarded } from '../platform/adflow';
import { platform } from '../platform/ads';
import { recentEvents } from '../platform/analytics';
import { BoardView } from '../render/board';
import { copyText, formatTime } from '../share';
import { addDays, load, persist, type PracticeKey } from '../state/storage';
import { clear, h } from './dom';
import { capySvg, icons, inline } from './icons';

type ScreenName = 'home' | 'play' | 'archive';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function prettyDate(date: string, withDow = false): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = DOWS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${withDow ? dow + ', ' : ''}${MONTHS[m - 1]} ${d}`;
}

export function boot(root: HTMLElement): void {
  const save = load();
  synth.setMuted(save.mute);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) document.documentElement.classList.add('reduce');

  // ---- static DOM -----------------------------------------------------------
  const soundBtns: HTMLButtonElement[] = [];
  const soundBtn = (): HTMLButtonElement => {
    const b = h('button', { class: 'icon-btn', 'aria-label': 'Toggle sound', onclick: toggleSound });
    soundBtns.push(b);
    return b;
  };

  const homeEl = h('section', { class: 'screen on', id: 'home' });
  const archiveEl = h('section', { class: 'screen', id: 'archive' });

  const titleEl = h('div', { class: 'title', id: 'play-title' });
  const timeVal = h('b', null, '0:00');
  const undoVal = h('b', null, '0');
  const leftVal = h('b', null, '0');
  const canvas = h('canvas', { id: 'board', 'aria-label': 'Puzzle board' });
  const btnUndo = h('button', { class: 'btn ghost', onclick: () => game?.undoMove() }, h('span', { class: 'ico', html: icons.undo }), 'Undo');
  const btnRestart = h('button', { class: 'btn ghost', onclick: () => game?.restartPuzzle() }, h('span', { class: 'ico', html: icons.restart }), 'Restart');
  const btnMenu = h('button', { class: 'btn primary', onclick: () => openMenu() }, h('span', { class: 'ico', html: icons.menu }), 'Menu');
  const playEl = h(
    'section',
    { class: 'screen', id: 'play' },
    h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => leavePlay() }, h('span', { html: icons.back })),
      titleEl,
      soundBtn(),
    ),
    h(
      'div',
      { class: 'hud' },
      h('div', { class: 'chip' }, h('span', { class: 'i', html: icons.timer }), timeVal),
      h('div', { class: 'chip' }, h('span', { html: icons.undo, class: 'mini' }), ' ', undoVal),
      h('div', { class: 'chip' }, h('span', { class: 'i', html: icons.tangerine }), leftVal, ' left'),
    ),
    h('div', { class: 'board-wrap' }, canvas),
    h('div', { class: 'controls' }, btnUndo, btnRestart, btnMenu),
  );

  const modalEl = h('div', { class: 'modal', id: 'modal' });
  const toastEl = h('div', { class: 'toast', id: 'toast' });
  const adEl = h('div', { class: 'ad-block', id: 'adblock' }, h('div', { class: 'ad-box' }, h('div', { class: 'spinner' }), h('div', null, 'Ad playing…'), h('small', null, 'preview build, no real ad')));
  root.append(homeEl, archiveEl, playEl, modalEl, toastEl, adEl);

  const board = new BoardView(canvas as HTMLCanvasElement);
  let game: Game | null = null;
  let screen: ScreenName = 'home';
  let modalDismiss: (() => void) | null = null;

  // ---- helpers ----------------------------------------------------------------
  function updateSound(): void {
    for (const b of soundBtns) b.innerHTML = save.mute ? icons.soundOff : icons.soundOn;
  }

  function toggleSound(): void {
    synth.unlock();
    save.mute = !save.mute;
    synth.setMuted(save.mute);
    persist();
    updateSound();
    synth.click();
  }

  let toastTimer = 0;
  function toast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 2400);
  }

  function setBusy(b: boolean): void {
    adEl.classList.toggle('on', b);
  }

  function go(next: ScreenName): void {
    screen = next;
    homeEl.classList.toggle('on', next === 'home');
    playEl.classList.toggle('on', next === 'play');
    archiveEl.classList.toggle('on', next === 'archive');
    synth.music(next === 'play' ? 'game' : 'title');
    if (next === 'home') renderHome();
    if (next === 'archive') renderArchive();
  }

  // first tap anywhere unlocks audio so the music can start
  window.addEventListener('pointerdown', () => synth.unlock(), { once: true });
  window.addEventListener('keydown', () => synth.unlock(), { once: true });

  function showModal(card: HTMLElement, dismiss: (() => void) | null): void {
    clear(modalEl);
    modalEl.append(card);
    modalEl.classList.add('on');
    modalDismiss = dismiss;
    synth.whoosh();
  }

  function hideModal(): void {
    modalEl.classList.remove('on');
    modalDismiss = null;
  }

  modalEl.addEventListener('pointerdown', (e) => {
    if (e.target === modalEl && modalDismiss) modalDismiss();
  });

  const btn = (label: string | Node, cls: string, onclick: () => void, sub?: string): HTMLButtonElement =>
    h(
      'button',
      {
        class: `btn ${cls}`,
        onclick: () => {
          synth.unlock();
          synth.click();
          onclick();
        },
      },
      label,
      sub ? h('small', null, sub) : null,
    );

  // ---- play flow ----------------------------------------------------------------
  const hooks: GameHooks = {
    onHud: (hud: Hud) => {
      timeVal.textContent = formatTime(hud.ms / 1000);
      undoVal.textContent = String(hud.undos);
      leftVal.textContent = String(hud.left);
    },
    onStuck: (b) => {
      btnUndo.classList.toggle('pulse', b);
      if (b) toast('No moves left. Undo and try another path!');
    },
    onWin: (r) => showResult(r),
    onToast: toast,
    onBusy: setBusy,
  };

  function launch(cfg: PlayConfig): void {
    game?.close();
    hideModal();
    btnUndo.classList.remove('pulse');
    titleEl.textContent = cfg.title;
    go('play');
    game = new Game(board, cfg, hooks, reduce);
  }

  function startDaily(): void {
    const d = today();
    launch({ mode: 'daily', def: d.def, title: `Daily #${d.number}`, shareTitle: `Capy Daily #${d.number}`, date: d.date });
  }

  function startArchive(date: string): void {
    const d = dailyFor(date);
    if (d.date === today().date) {
      startDaily();
      return;
    }
    launch({ mode: 'archive', def: d.def, title: `Daily #${d.number}`, shareTitle: `Capy Daily #${d.number}`, date: d.date });
  }

  function startPractice(key: PracticeKey): void {
    const pack = PRACTICE[key];
    const idx = save.practice[key] % pack.length;
    const label = PRACTICE_META[key].label;
    launch({
      mode: 'practice',
      def: pack[idx],
      title: `${label} #${idx + 1}`,
      shareTitle: `Capy Practice ${label} #${idx + 1}`,
      practiceKey: key,
      practiceIndex: save.practice[key],
    });
  }

  function leavePlay(): void {
    synth.click();
    game?.close();
    game = null;
    hideModal();
    go('home');
  }

  // ---- pause / hint menu ------------------------------------------------------------
  function openMenu(): void {
    if (!game || game.isWon || game.isBusy) return;
    synth.unlock();
    game.pause();
    const card = h(
      'div',
      { class: 'card menu' },
      h('h2', null, 'Paused'),
      btn('Resume', 'primary', closeMenu),
      btn(h('span', { class: 'lbl' }, h('span', { class: 'i', html: icons.ad }), 'Hint'), 'hint', () => void onHint(), 'Watch a short ad'),
      h('div', { class: 'row' }, btn('Restart', 'ghost', () => { closeMenu(); game?.restartPuzzle(); }), btn('Home', 'ghost', leavePlay)),
    );
    showModal(card, closeMenu);
  }

  function closeMenu(): void {
    hideModal();
    game?.resume();
  }

  async function onHint(): Promise<void> {
    if (!game) return;
    const ok = await game.requestHint();
    if (ok) closeMenu();
  }

  // ---- result card ---------------------------------------------------------------------
  function stat(icon: string, label: string, value: Node | string, i: number): HTMLElement {
    return h('div', { class: 'stat', style: `animation-delay:${180 + i * 110}ms` }, h('div', { class: 'stat-ico', html: icon }), h('div', { class: 'stat-val' }, value), h('div', { class: 'stat-label' }, label));
  }

  function showResult(r: WinResult): void {
    const g = game;
    if (!g) return;
    const cfg = g.cfg;
    const timeEl = h('b', null, '0:00');
    const streakEl = r.streak > 0 ? h('div', { class: `streak ${r.newBest ? 'best' : ''}` }, h('span', { class: 'i', html: icons.flame }), ' ', h('b', null, String(r.streak)), r.streak === 1 ? ' day' : ' day streak', r.newBest ? '  New best!' : '') : null;
    const shareBtn = btn('Share result', cfg.mode === 'practice' ? 'ghost' : 'primary', () => void doShare(r.share, shareBtn, card));
    const buttons: HTMLElement[] = [];
    if (cfg.mode === 'practice' && cfg.practiceKey) {
      const key = cfg.practiceKey;
      buttons.push(btn(h('span', { class: 'lbl' }, 'Next puzzle', h('span', { class: 'i', html: icons.next })), 'primary', () => void nextPractice(key)), shareBtn, btn('Home', 'ghost', leavePlay));
    } else {
      buttons.push(shareBtn, btn('Past dailies', 'ghost', () => { game?.close(); game = null; hideModal(); go('archive'); }), btn('Home', 'ghost', leavePlay));
    }
    const card = h(
      'div',
      { class: 'card result' },
      h('div', { class: 'result-capy', html: capySvg('happy') }),
      h('h2', null, r.scored ? 'Ahh, so warm!' : 'Solved again!'),
      h('p', { class: 'sub' }, `${cfg.title} · ${cfg.def.n}×${cfg.def.n}`),
      h('div', { class: 'stats' }, stat(icons.timer, 'Time', timeEl, 0), stat(icons.undo, 'Undos', String(r.undos), 1), stat(icons.bulb, 'Hints', String(r.hints), 2)),
      streakEl,
      r.scored ? null : h('p', { class: 'note' }, 'Replay: not scored'),
      h('div', { class: 'stack' }, ...buttons),
    );
    showModal(card, null);
    countUp(timeEl, r.time);
  }

  function countUp(el: HTMLElement, target: number): void {
    if (reduce || target <= 0) {
      el.textContent = formatTime(target);
      return;
    }
    const dur = Math.min(900, 350 + target * 12);
    const t0 = performance.now() + 250;
    let lastTick = 0;
    const tick = (now: number): void => {
      const p = Math.max(0, Math.min(1, (now - t0) / dur));
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatTime(target * eased);
      if (p > 0 && p < 1 && now - lastTick > 55) {
        lastTick = now;
        synth.tick(p);
      }
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = formatTime(target);
    };
    requestAnimationFrame(tick);
  }

  async function doShare(text: string, button: HTMLButtonElement, card: HTMLElement): Promise<void> {
    const ok = await copyText(text);
    if (ok) {
      toast('Copied! Paste it anywhere.');
      button.classList.add('done');
      button.firstChild!.textContent = 'Copied ✓';
      return;
    }
    // Fallback: a selectable box
    let box = card.querySelector<HTMLTextAreaElement>('textarea');
    if (!box) {
      box = h('textarea', { class: 'sharebox', readonly: 'readonly', rows: '3' });
      box.value = text;
      card.querySelector('.stack')?.before(box);
    }
    box.focus();
    box.select();
    toast('Select the text and copy it.');
  }

  async function nextPractice(key: PracticeKey): Promise<void> {
    await showMidgame('practice_next', setBusy);
    startPractice(key);
  }

  // ---- help ------------------------------------------------------------------------------
  function openHelp(): void {
    synth.unlock();
    const row = (icon: string, text: string): HTMLElement =>
      h('div', { class: 'help-row' }, h('div', { class: `help-ico ${icon.includes('capy-svg') ? 'mini-capy' : ''}`, html: icon }), h('div', null, text));
    const card = h(
      'div',
      { class: 'card help' },
      h('h2', null, 'How to play'),
      row(capySvg('idle'), 'Hop to a neighbouring tile. Tap, drag or use the arrow keys.'),
      row(icons.grass, 'Step on every green tile exactly once. Rocks block the way.'),
      row(icons.spring, 'The hot spring opens after the last tile. Finish there!'),
      row(icons.undo, 'Stuck? Undo as often as you like. Only the time counts.'),
      btn('Got it', 'primary', () => { save.seenHelp = true; persist(); hideModal(); game?.resume(); }),
    );
    game?.pause();
    showModal(card, () => { save.seenHelp = true; persist(); hideModal(); game?.resume(); });
  }

  // ---- home --------------------------------------------------------------------------------
  let countdownTimer = 0;

  function streakNow(): number {
    const d = today().date;
    const { last, count } = save.streak;
    return last === d || last === addDays(d, -1) ? count : 0;
  }

  function renderHome(): void {
    clear(homeEl);
    const d = today();
    const rec = save.daily[d.id];
    const preview = utcToday() < LAUNCH;
    const streak = streakNow();
    const countdown = h('div', { class: 'countdown' });

    const dailyCard = h(
      'div',
      { class: `daily-card ${rec ? 'solved' : ''}`, style: 'animation-delay:120ms' },
      h('div', { class: 'daily-head' }, h('div', null, h('div', { class: 'daily-title' }, `Daily #${d.number}`), h('div', { class: 'daily-sub' }, `${d.def.n}×${d.def.n} · ${prettyDate(d.date, true)}`)), streak > 0 ? h('div', { class: 'streak-chip' }, h('span', { class: 'i', html: icons.flame }), String(streak)) : null),
      rec ? h('div', { class: 'solved-line' }, h('span', { html: icons.check }), ` Solved in ${formatTime(rec.time)}`) : null,
      btn(rec ? 'Replay (not scored)' : 'Play today', rec ? 'ghost' : 'primary big', startDaily),
      preview ? h('div', { class: 'preview-tag' }, `Preview · launches ${prettyDate(LAUNCH)}, 2027`) : countdown,
    );

    const practice = h(
      'div',
      { class: 'practice', style: 'animation-delay:240ms' },
      h('div', { class: 'section-label' }, 'Practice · endless'),
      h(
        'div',
        { class: 'practice-row' },
        ...(Object.keys(PRACTICE_META) as PracticeKey[]).map((k) =>
          h(
            'button',
            { class: `pchip ${k}`, onclick: () => { synth.unlock(); synth.click(); startPractice(k); } },
            h('b', null, PRACTICE_META[k].label),
            h('span', null, `${PRACTICE_META[k].n}×${PRACTICE_META[k].n}`),
            h('small', null, `#${(save.practice[k] % PRACTICE[k].length) + 1}`),
          ),
        ),
      ),
    );

    homeEl.append(
      h('header', { class: 'topbar right' }, h('button', { class: 'icon-btn', 'aria-label': 'How to play', onclick: openHelp }, h('span', { html: icons.help })), soundBtn()),
      h('div', { class: 'home-inner' },
        h('div', { class: 'logo' }, h('div', { class: 'logo-capy', html: capySvg('idle') }), h('h1', null, 'Capy ', h('span', null, 'Daily')), h('p', null, 'Guide the capybara to the hot spring.')),
        dailyCard,
        practice,
        h('button', { class: 'archive-btn', style: 'animation-delay:360ms', onclick: () => { synth.unlock(); synth.click(); go('archive'); } }, h('span', { html: icons.calendar }), ' Past dailies'),
      ),
    );
    updateSound();

    window.clearInterval(countdownTimer);
    if (!preview && !new URLSearchParams(location.search).get('date')) {
      const upd = (): void => {
        const now = new Date();
        const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
        const s = Math.max(0, Math.floor((next - now.getTime()) / 1000));
        const p = (n: number): string => String(n).padStart(2, '0');
        countdown.textContent = `Next puzzle in ${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
      };
      upd();
      countdownTimer = window.setInterval(upd, 1000);
    }
  }

  // ---- archive --------------------------------------------------------------------------------
  function renderArchive(): void {
    clear(archiveEl);
    const dates = archiveDates();
    const t = today().date;
    const grid = h('div', { class: 'archive-grid' });
    dates.forEach((date, i) => {
      const d = dailyFor(date);
      const rec = save.daily[d.id];
      const free = i < 3 || save.unlocked.includes(d.id) || !!rec;
      const chip = h(
        'button',
        { class: `achip ${rec ? 'done' : ''} ${free ? '' : 'locked'}`, style: `animation-delay:${Math.min(i, 20) * 28}ms`, onclick: () => { synth.unlock(); synth.click(); onArchivePick(date, free); } },
        h('b', null, `#${d.number}`),
        h('span', null, prettyDate(date)),
        h('small', { html: rec ? `${inline(icons.check)} ${formatTime(rec.time)}` : free ? `${d.def.n}×${d.def.n}` : `${inline(icons.lock)} locked` }),
      );
      if (date === t) chip.classList.add('today');
      grid.append(chip);
    });
    archiveEl.append(
      h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => { synth.click(); go('home'); } }, h('span', { html: icons.back })), h('div', { class: 'title' }, 'Past dailies'), soundBtn()),
      h('div', { class: 'archive-scroll' }, dates.length <= 1 ? h('p', { class: 'empty' }, `Past dailies show up here after ${prettyDate(LAUNCH)}.`) : null, grid),
    );
    updateSound();
  }

  function onArchivePick(date: string, free: boolean): void {
    if (free) {
      startArchive(date);
      return;
    }
    const d = dailyFor(date);
    const card = h(
      'div',
      { class: 'card menu' },
      h('h2', null, `Daily #${d.number}`),
      h('p', { class: 'sub' }, `${prettyDate(date, true)} · ${d.def.n}×${d.def.n}`),
      btn(h('span', { class: 'lbl' }, h('span', { class: 'i', html: icons.ad }), 'Unlock'), 'hint', () => void unlock(date), 'Watch a short ad'),
      btn('Not now', 'ghost', hideModal),
    );
    showModal(card, hideModal);
  }

  async function unlock(date: string): Promise<void> {
    const d = dailyFor(date);
    const ok = await showRewarded('archive_unlock', setBusy);
    if (!ok) {
      toast('No ad available right now. Try again in a bit.');
      return;
    }
    save.unlocked.push(d.id);
    persist();
    hideModal();
    startArchive(date);
  }

  // ---- keyboard ---------------------------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    synth.unlock();
    const k = e.key.toLowerCase();
    if (k === 'm') {
      toggleSound();
      return;
    }
    if (k === 'escape') {
      if (modalEl.classList.contains('on')) modalDismiss?.();
      else if (screen === 'play') openMenu();
      else if (screen === 'archive') go('home');
      return;
    }
    if (screen !== 'play' || !game || modalEl.classList.contains('on')) return;
    const dirs: Record<string, [number, number]> = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[k]) {
      e.preventDefault();
      game.keyMove(dirs[k][0], dirs[k][1]);
    } else if (k === 'z' || k === 'backspace') {
      e.preventDefault();
      game.undoMove();
    } else if (k === 'r') {
      game.restartPuzzle();
    } else if (k === 'p') {
      openMenu();
    }
  });

  // ---- pointer on the board ------------------------------------------------------------------------
  let dragging = false;
  let lastCell = -1;
  canvas.addEventListener('pointerdown', (e) => {
    synth.unlock();
    if (!game) return;
    canvas.setPointerCapture(e.pointerId);
    dragging = true;
    lastCell = board.cellAt(e.clientX, e.clientY);
    if (lastCell >= 0) game.tapCell(lastCell);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !game) return;
    const idx = board.cellAt(e.clientX, e.clientY);
    if (idx < 0 || idx === lastCell) return;
    lastCell = idx;
    game.dragCell(idx);
  });
  const endDrag = (): void => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---- boot ------------------------------------------------------------------------------------------
  updateSound();
  synth.music("title");
  renderHome();
  platform.loadingFinished();

  const q = new URLSearchParams(location.search);
  const pid = q.get('puzzle');
  if (pid) {
    const def = findPuzzle(pid);
    if (def) {
      const isDaily = def.id.startsWith('d-');
      launch({
        mode: isDaily ? 'archive' : 'practice',
        def,
        title: def.id,
        shareTitle: `Capy ${def.id}`,
        date: isDaily ? def.id.slice(2) : undefined,
        practiceKey: undefined,
      });
    }
  } else if (!save.seenHelp) {
    window.setTimeout(openHelp, 500);
  }

  if (q.get('debug')) {
    (window as unknown as Record<string, unknown>).__capy = {
      get state() {
        return game?.state ?? null;
      },
      events: recentEvents,
      dayNumber,
    };
  }
}
