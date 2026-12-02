import {
  CELL_COUNT,
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  cloneTiles,
  evaluateCircuit,
  formatDuration,
  formatShareText,
  generateDailyPuzzle,
  getParRating,
  getTodayUtcDate,
  isValidUtcDate,
  rotateTileAt,
  solvePuzzle,
  type CircuitEvaluation,
  type DailyPuzzle,
  type TileState,
} from '../shared/puzzle.ts';

interface LeaderboardEntry {
  rank: number;
  username: string;
  moves: number;
  elapsedSeconds: number;
  ratingCode: string;
}

interface UserProfile {
  username: string;
  streak: number;
  bestStreak: number;
  totalSolved: number;
  lastSolvedDate: string | null;
}

interface InitResponse {
  dateUtc: string;
  subredditName: string;
  isDevvit: boolean;
  canPostComment: boolean;
  puzzle: {
    dateUtc: string;
    puzzleNumber: number;
    size: number;
    parMoves: number;
    totalRelays: number;
    sourceIndex: number;
    coreIndex: number;
    initialTiles: TileState[];
  };
  user: UserProfile;
  existingSolve: {
    moves: number;
    elapsedSeconds: number;
  } | null;
  leaderboard: LeaderboardEntry[];
  dailyStats: {
    totalSolvers: number;
    parOrBetterCount: number;
  };
}

class SynthAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.ctx = new window.AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.055);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.065);
  }

  playRelayLit() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  }

  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }
}

const audio = new SynthAudio();

const state = {
  dateUtc: getTodayUtcDate(),
  subredditName: 'SignalGridDaily',
  isDevvit: false,
  canPostComment: false,
  puzzle: null as DailyPuzzle | null,
  tiles: [] as TileState[],
  visualAngles: new Array<number>(CELL_COUNT).fill(0),
  history: [] as number[],
  moves: 0,
  elapsedSeconds: 0,
  timerHandle: null as number | null,
  solved: false,
  submitted: false,
  user: {
    username: 'local_engineer',
    streak: 0,
    bestStreak: 0,
    totalSolved: 0,
    lastSolvedDate: null,
  } as UserProfile,
  leaderboard: [] as LeaderboardEntry[],
  totalSolvers: 0,
  shareText: '',
  prevLitRelays: 0,
};

// DOM elements
const elMeta = document.getElementById('puzzle-meta')!;
const elCountdown = document.getElementById('utc-countdown')!;
const elMoves = document.getElementById('hud-moves')!;
const elPar = document.getElementById('hud-par')!;
const elRelays = document.getElementById('hud-relays')!;
const elTime = document.getElementById('hud-time')!;
const elStreak = document.getElementById('hud-streak')!;
const elChassis = document.getElementById('pcb-chassis')!;
const elBoard = document.getElementById('grid-board')!;
const elStatusChip = document.getElementById('status-chip')!;
const elPowerPct = document.getElementById('power-pct')!;
const elPowerBar = document.getElementById('power-bar-fill')!;
const elLbSolvers = document.getElementById('lb-solvers')!;
const elLbList = document.getElementById('leaderboard-list')!;

const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnHint = document.getElementById('btn-hint') as HTMLButtonElement;
const btnOpenShare = document.getElementById('btn-open-share') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const elSoundIcon = document.getElementById('sound-icon')!;
const btnHelp = document.getElementById('btn-help') as HTMLButtonElement;

const winModal = document.getElementById('win-modal')!;
const elWinBadge = document.getElementById('win-rating-badge')!;
const elWinMoves = document.getElementById('win-moves')!;
const elWinTime = document.getElementById('win-time')!;
const elWinStreak = document.getElementById('win-streak')!;
const elSharePreview = document.getElementById('share-preview')!;
const elCopyStatus = document.getElementById('copy-status')!;
const elPostFeedback = document.getElementById('post-comment-feedback')!;
const btnCopyShare = document.getElementById('btn-copy-share') as HTMLButtonElement;
const btnPostComment = document.getElementById('btn-post-comment') as HTMLButtonElement;
const btnCloseWin = document.getElementById('btn-close-win') as HTMLButtonElement;

const helpModal = document.getElementById('help-modal')!;
const btnCloseHelp = document.getElementById('btn-close-help') as HTMLButtonElement;
const btnHelpPlay = document.getElementById('btn-help-play') as HTMLButtonElement;

const elToast = document.getElementById('toast')!;
let toastTimer: number | null = null;

function showToast(msg: string) {
  elToast.textContent = msg;
  elToast.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elToast.classList.add('hidden'), 2400);
}

function renderTileSvg(tile: TileState, energized: boolean): string {
  const outerStroke = energized ? '#06B6D4' : '#32455F';
  const mainStroke = energized ? '#22D3EE' : '#4A617F';
  const innerStroke = energized ? '#CFFAFE' : '#26364D';
  const padFill = energized ? '#38BDF8' : '#475569';

  if (tile.kind === 'block') {
    return `
      <svg class="tile-svg" viewBox="0 0 100 100" aria-hidden="true">
        <rect x="14" y="14" width="72" height="72" rx="10" fill="#101827" stroke="#243247" stroke-width="2" />
        <line x1="26" y1="30" x2="74" y2="30" stroke="#1E293B" stroke-width="5" stroke-linecap="round" />
        <line x1="26" y1="43" x2="74" y2="43" stroke="#1E293B" stroke-width="5" stroke-linecap="round" />
        <line x1="26" y1="57" x2="74" y2="57" stroke="#1E293B" stroke-width="5" stroke-linecap="round" />
        <line x1="26" y1="70" x2="74" y2="70" stroke="#1E293B" stroke-width="5" stroke-linecap="round" />
        <circle cx="22" cy="22" r="2.5" fill="#334155" />
        <circle cx="78" cy="22" r="2.5" fill="#334155" />
        <circle cx="22" cy="78" r="2.5" fill="#334155" />
        <circle cx="78" cy="78" r="2.5" fill="#334155" />
      </svg>
    `;
  }

  // Draw arms based on UNROTATED baseMask; CSS .tile-rotor rotates the SVG smoothly!
  const mask = tile.baseMask;
  const armParts: string[] = [];
  const flowParts: string[] = [];
  const pads: string[] = [];

  const drawArm = (x2: number, y2: number, px: number, py: number) => {
    armParts.push(
      `<line x1="50" y1="50" x2="${x2}" y2="${y2}" stroke="${outerStroke}" stroke-width="20" stroke-linecap="round" opacity="${energized ? '0.35' : '0.45'}" />` +
      `<line x1="50" y1="50" x2="${x2}" y2="${y2}" stroke="${mainStroke}" stroke-width="12" stroke-linecap="round" />` +
      `<line x1="50" y1="50" x2="${x2}" y2="${y2}" stroke="${innerStroke}" stroke-width="4" stroke-linecap="round" />`
    );
    if (energized) {
      flowParts.push(
        `<line class="wire-flow" x1="50" y1="50" x2="${x2}" y2="${y2}" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" opacity="0.85" />`
      );
    }
    pads.push(`<circle cx="${px}" cy="${py}" r="5.5" fill="${padFill}" />`);
  };

  if (mask & DIR_N) drawArm(50, 0, 50, 6);
  if (mask & DIR_E) drawArm(100, 50, 94, 50);
  if (mask & DIR_S) drawArm(50, 100, 50, 94);
  if (mask & DIR_W) drawArm(0, 50, 6, 50);

  let hubSvg = `<circle cx="50" cy="50" r="8" fill="${mainStroke}" /><circle cx="50" cy="50" r="3.5" fill="${innerStroke}" />`;

  if (tile.kind === 'source') {
    hubSvg = `
      <circle cx="50" cy="50" r="24" fill="#3B150E" stroke="#FF5722" stroke-width="3.5" />
      <circle cx="50" cy="50" r="16" fill="#FF4500" opacity="0.32" />
      <path d="M52 36L42 52H50L48 64L58 48H50L52 36Z" fill="#FFF7ED" stroke="#FDBA74" stroke-width="1" stroke-linejoin="round" />
    `;
  } else if (tile.kind === 'core') {
    const coreRing = energized ? '#10B981' : '#64748B';
    const coreFill = energized ? '#064E3B' : '#1E293B';
    const coreDot = energized ? '#6EE7B7' : '#94A3B8';
    hubSvg = `
      <polygon points="50,24 72,37 72,63 50,76 28,63 28,37" fill="${coreFill}" stroke="${coreRing}" stroke-width="3.5" />
      <polygon points="50,34 64,42 64,58 50,66 36,58 36,42" fill="none" stroke="${coreDot}" stroke-width="2" opacity="0.85" />
      <circle cx="50" cy="50" r="7" fill="${coreDot}" />
    `;
  } else if (tile.isRelay) {
    const rStroke = energized ? '#34D399' : '#F59E0B';
    const rFill = energized ? '#065F46' : '#3A2608';
    const rInner = energized ? '#A7F3D0' : '#FDE68A';
    hubSvg = `
      <polygon points="50,28 66,34 72,50 66,66 50,72 34,66 28,50 34,34" fill="${rFill}" stroke="${rStroke}" stroke-width="3" />
      <circle cx="50" cy="50" r="9" fill="${rInner}" />
    `;
  }

  return `
    <svg class="tile-svg" viewBox="0 0 100 100" aria-hidden="true">
      ${armParts.join('')}
      ${flowParts.join('')}
      ${pads.join('')}
      ${hubSvg}
    </svg>
  `;
}

function buildBoardDom() {
  elBoard.innerHTML = '';
  for (let i = 0; i < CELL_COUNT; i++) {
    const tile = state.tiles[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tile kind-${tile.kind} ${tile.rotatable ? 'rotatable' : 'fixed'}`;
    btn.dataset.index = String(i);
    btn.setAttribute('role', 'gridcell');
    btn.setAttribute(
      'aria-label',
      `Row ${tile.row + 1} Col ${tile.col + 1} ${tile.isRelay ? 'Relay ' : ''}${tile.kind}`
    );

    const rotor = document.createElement('span');
    rotor.className = 'tile-rotor';
    btn.appendChild(rotor);

    if (tile.kind === 'source') {
      const b = document.createElement('span');
      b.className = 'tile-badge badge-src';
      b.textContent = 'SRC';
      btn.appendChild(b);
    } else if (tile.kind === 'core') {
      const b = document.createElement('span');
      b.className = 'tile-badge badge-core';
      b.textContent = 'CORE';
      btn.appendChild(b);
    } else if (tile.isRelay) {
      const b = document.createElement('span');
      b.className = 'tile-badge badge-rly';
      b.textContent = 'RLY';
      btn.appendChild(b);
    }

    if (tile.rotatable) {
      btn.addEventListener('click', () => handleTileRotate(i));
    }

    elBoard.appendChild(btn);
  }
}

function renderBoardState(evaluation: CircuitEvaluation) {
  const buttons = elBoard.children;
  for (let i = 0; i < CELL_COUNT; i++) {
    const tile = state.tiles[i];
    const btn = buttons[i] as HTMLElement | undefined;
    if (!btn) continue;

    const isLive = evaluation.energized[i];
    btn.classList.toggle('energized', isLive);
    const rotor = btn.querySelector('.tile-rotor') as HTMLElement;
    rotor.style.transform = `rotate(${state.visualAngles[i]}deg)`;
    rotor.innerHTML = renderTileSvg(tile, isLive);
  }

  // HUD
  const par = state.puzzle?.parMoves ?? 0;
  elMoves.textContent = String(state.moves);
  elPar.textContent = `/ PAR ${par}`;
  elTime.textContent = formatDuration(state.elapsedSeconds);
  elStreak.textContent = `🔥 ${state.user.streak}d`;

  // Relay pips
  elRelays.innerHTML = '';
  for (let r = 0; r < evaluation.totalRelays; r++) {
    const pip = document.createElement('span');
    pip.className = `relay-pip ${r < evaluation.energizedRelays ? 'lit' : ''}`;
    elRelays.appendChild(pip);
  }

  // Signal integrity meter
  const totalTargets = evaluation.totalRelays + 1;
  const litTargets = evaluation.energizedRelays + (evaluation.coreEnergized ? 1 : 0);
  const pct = Math.round((litTargets / Math.max(1, totalTargets)) * 100);
  elPowerPct.textContent = `${pct}%`;
  elPowerBar.style.width = `${pct}%`;

  elChassis.classList.toggle('solved', evaluation.solved);
  elStatusChip.textContent = evaluation.solved ? 'CIRCUIT LOCKED' : 'ROUTING';
  elStatusChip.className = `status-chip ${evaluation.solved ? 'status-locked' : 'status-standby'}`;

  btnUndo.disabled = state.history.length === 0 || state.solved;
  btnReset.disabled = state.moves === 0 || state.solved;
  btnHint.disabled = state.solved;
  btnOpenShare.classList.toggle('hidden', !state.solved);
}

function renderLeaderboard() {
  elLbSolvers.textContent = `${state.totalSolvers} solved`;
  if (state.leaderboard.length === 0) {
    elLbList.innerHTML = `<div class="lb-empty">Be the first engineer to lock today's circuit.</div>`;
    return;
  }

  elLbList.innerHTML = state.leaderboard
    .slice(0, 8)
    .map((entry) => {
      const isMe = entry.username === state.user.username;
      const topCls = entry.rank <= 3 ? `top-${entry.rank}` : '';
      return `
        <div class="lb-row ${isMe ? 'lb-me' : ''}">
          <span class="lb-rank ${topCls}">#${entry.rank}</span>
          <span class="lb-user">u/${escapeHtml(entry.username)}</span>
          <span class="lb-moves">${entry.moves}m</span>
          <span class="lb-time">${formatDuration(entry.elapsedSeconds)}</span>
        </div>
      `;
    })
    .join('');
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function startTimer() {
  if (state.timerHandle !== null) return;
  state.timerHandle = window.setInterval(() => {
    if (!state.solved) {
      state.elapsedSeconds += 1;
      elTime.textContent = formatDuration(state.elapsedSeconds);
    }
  }, 1000);
}

function stopTimer() {
  if (state.timerHandle !== null) {
    window.clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

function handleTileRotate(index: number) {
  if (state.solved || !state.puzzle) return;
  const tile = state.tiles[index];
  if (!tile || !tile.rotatable) return;

  startTimer();
  state.tiles = rotateTileAt(state.tiles, index, 1);
  state.visualAngles[index] += 90;
  state.history.push(index);
  state.moves += 1;

  const evaluation = evaluateCircuit(state.tiles);
  if (evaluation.solved) {
    audio.playVictory();
    onCircuitSolved(evaluation);
  } else if (evaluation.energizedRelays > state.prevLitRelays) {
    audio.playRelayLit();
  } else {
    audio.playClick();
  }
  state.prevLitRelays = evaluation.energizedRelays;
  renderBoardState(evaluation);
}

function handleUndo() {
  if (state.solved || state.history.length === 0) return;
  const lastIdx = state.history.pop()!;
  state.tiles = rotateTileAt(state.tiles, lastIdx, -1);
  state.visualAngles[lastIdx] -= 90;
  state.moves = Math.max(0, state.moves - 1);
  audio.playClick();

  const evaluation = evaluateCircuit(state.tiles);
  state.prevLitRelays = evaluation.energizedRelays;
  renderBoardState(evaluation);
}

function handleReset() {
  if (state.solved || !state.puzzle) return;
  state.tiles = cloneTiles(state.puzzle.initialTiles);
  state.visualAngles = state.tiles.map((t) => t.rotation * 90);
  state.history = [];
  state.moves = 0;
  audio.playClick();

  const evaluation = evaluateCircuit(state.tiles);
  state.prevLitRelays = evaluation.energizedRelays;
  renderBoardState(evaluation);
  showToast('Board reset to initial state');
}

function handleHint() {
  if (state.solved || !state.puzzle) return;
  const localRef = generateDailyPuzzle(state.dateUtc);
  // Find a circuit tile from solutionSteps that does not yet match solution rotation
  let candidateIdx: number | null = null;
  for (const step of localRef.solutionSteps) {
    const curr = state.tiles[step.index];
    const targetRot = localRef.solutionRotations[step.index];
    const period = curr.kind === 'straight' ? 2 : 4;
    if ((curr.rotation % period) !== (targetRot % period)) {
      candidateIdx = step.index;
      break;
    }
  }
  if (candidateIdx === null) {
    showToast('All key traces are aligned — check your final junction!');
    return;
  }

  const el = elBoard.children[candidateIdx] as HTMLElement | undefined;
  if (el) {
    el.classList.remove('hint-pulse');
    void el.offsetWidth;
    el.classList.add('hint-pulse');
    const colLetter = String.fromCharCode(65 + (candidateIdx % 5));
    const rowNum = Math.floor(candidateIdx / 5) + 1;
    showToast(`Signal probe: inspect tile ${colLetter}${rowNum}`);
  }
}

async function onCircuitSolved(evaluation: CircuitEvaluation) {
  if (!state.puzzle) return;
  state.solved = true;
  stopTimer();

  const localShare = formatShareText({
    dateUtc: state.dateUtc,
    puzzleNumber: state.puzzle.puzzleNumber,
    moves: state.moves,
    parMoves: state.puzzle.parMoves,
    elapsedSeconds: state.elapsedSeconds,
    streak: Math.max(1, state.user.streak),
    tiles: state.tiles,
    evaluation,
    subredditName: state.subredditName,
  });
  state.shareText = localShare;
  openWinModal();

  if (state.submitted) return;
  state.submitted = true;

  try {
    const resp = await fetch('/api/submit-score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateUtc: state.dateUtc,
        moves: state.moves,
        elapsedSeconds: state.elapsedSeconds,
        rotations: state.tiles.map((t) => t.rotation),
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data.user) state.user = data.user;
      if (Array.isArray(data.leaderboard)) state.leaderboard = data.leaderboard;
      if (data.dailyStats) state.totalSolvers = data.dailyStats.totalSolvers;
      if (typeof data.shareText === 'string') state.shareText = data.shareText;
      renderLeaderboard();
      renderBoardState(evaluation);
      syncWinModalContent();
    }
  } catch {
    // Offline/standalone fallback keeps local share card fully working
  }
}

function syncWinModalContent() {
  if (!state.puzzle) return;
  const rating = getParRating(state.moves, state.puzzle.parMoves);
  elWinBadge.textContent = `${rating.label} · ${rating.deltaLabel.toUpperCase()}`;
  elWinMoves.textContent = `${state.moves} / ${state.puzzle.parMoves}`;
  elWinTime.textContent = formatDuration(state.elapsedSeconds);
  elWinStreak.textContent = `🔥 ${Math.max(1, state.user.streak)}d`;
  elSharePreview.textContent = state.shareText;
}

function openWinModal() {
  syncWinModalContent();
  winModal.classList.remove('hidden');
}

function updateUtcCountdown() {
  const now = new Date();
  const nextUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diff = Math.max(0, Math.floor((nextUtc - now.getTime()) / 1000));
  const h = String(Math.floor(diff / 3600)).padStart(2, '0');
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
  const s = String(diff % 60).padStart(2, '0');
  elCountdown.textContent = `NEXT ${h}:${m}:${s}`;
}

async function copyShareText() {
  try {
    await navigator.clipboard.writeText(state.shareText);
    elCopyStatus.textContent = 'COPIED ✓';
    showToast('Spoiler-free Reddit comment copied!');
  } catch {
    // Fallback textarea copy for embedded webviews
    const ta = document.createElement('textarea');
    ta.value = state.shareText;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    elCopyStatus.textContent = 'COPIED ✓';
    showToast('Copied to clipboard!');
  }
}

async function postScoreToThread() {
  btnPostComment.disabled = true;
  try {
    const resp = await fetch('/api/post-comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: state.shareText }),
    });
    const data = await resp.json();
    elPostFeedback.classList.remove('hidden');
    if (resp.ok && data.mode === 'reddit') {
      elPostFeedback.textContent = 'Posted directly to the Reddit comment thread!';
    } else {
      await copyShareText();
      elPostFeedback.textContent = 'Copied! Paste directly into the Reddit post comments.';
    }
  } catch {
    await copyShareText();
  } finally {
    btnPostComment.disabled = false;
  }
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const queryDate = params.get('date');
  const previewMode = params.get('preview'); // 'mid' | 'win' for deterministic QA captures
  const targetDate = queryDate && isValidUtcDate(queryDate) ? queryDate : getTodayUtcDate();
  state.dateUtc = targetDate;

  let loadedFromServer = false;
  try {
    const resp = await fetch(`/api/init?date=${encodeURIComponent(targetDate)}`);
    if (resp.ok) {
      const data = (await resp.json()) as InitResponse;
      state.dateUtc = data.dateUtc;
      state.subredditName = data.subredditName;
      state.isDevvit = data.isDevvit;
      state.canPostComment = data.canPostComment;
      state.user = data.user;
      state.leaderboard = data.leaderboard;
      state.totalSolvers = data.dailyStats.totalSolvers;

      const localFull = generateDailyPuzzle(data.dateUtc);
      state.puzzle = localFull;
      state.tiles = cloneTiles(data.puzzle.initialTiles);
      loadedFromServer = true;
    }
  } catch {
    // Standalone offline fallback
  }

  if (!loadedFromServer) {
    const localPuzzle = generateDailyPuzzle(targetDate);
    state.puzzle = localPuzzle;
    state.tiles = cloneTiles(localPuzzle.initialTiles);
  }

  state.visualAngles = state.tiles.map((t) => t.rotation * 90);
  const p = state.puzzle!;
  elMeta.textContent = `ISSUE #${p.puzzleNumber} · ${p.dateUtc} UTC · r/${state.subredditName}`;

  buildBoardDom();

  // Optional deterministic QA preview states (never active on normal Reddit loads)
  if (previewMode === 'mid') {
    const solved = solvePuzzle(p);
    // Order solution steps from Source outward so mid-game preview shows live energized relays
    const [sr, sc] = [Math.floor(p.sourceIndex / 5), p.sourceIndex % 5];
    const orderedSteps = [...p.solutionSteps].sort((a, b) => {
      const da = Math.abs(Math.floor(a.index / 5) - sr) + Math.abs((a.index % 5) - sc);
      const db = Math.abs(Math.floor(b.index / 5) - sr) + Math.abs((b.index % 5) - sc);
      return da - db;
    });
    const takeSteps = Math.max(1, orderedSteps.length - 2);
    for (let s = 0; s < takeSteps; s++) {
      const step = orderedSteps[s];
      for (let c = 0; c < step.clicks; c++) {
        const nextTiles = rotateTileAt(state.tiles, step.index, 1);
        if (evaluateCircuit(nextTiles).solved) break;
        state.tiles = nextTiles;
        state.visualAngles[step.index] += 90;
        state.history.push(step.index);
        state.moves += 1;
      }
    }
    void solved;
    state.elapsedSeconds = 27;
    state.user.streak = Math.max(3, state.user.streak);
  } else if (previewMode === 'win') {
    const solved = solvePuzzle(p);
    for (const tileIdx of solved.moves) {
      state.tiles = rotateTileAt(state.tiles, tileIdx, 1);
      state.visualAngles[tileIdx] += 90;
      state.history.push(tileIdx);
      state.moves += 1;
    }
    state.elapsedSeconds = 42;
    state.user.streak = Math.max(4, state.user.streak);
    state.solved = true;
    state.submitted = true;
    const evalWin = evaluateCircuit(state.tiles);
    state.shareText = formatShareText({
      dateUtc: state.dateUtc,
      puzzleNumber: p.puzzleNumber,
      moves: state.moves,
      parMoves: p.parMoves,
      elapsedSeconds: state.elapsedSeconds,
      streak: state.user.streak,
      tiles: state.tiles,
      evaluation: evalWin,
      subredditName: state.subredditName,
    });
    renderBoardState(evalWin);
    renderLeaderboard();
    openWinModal();
    updateUtcCountdown();
    return;
  }

  const initialEval = evaluateCircuit(state.tiles);
  state.prevLitRelays = initialEval.energizedRelays;
  renderBoardState(initialEval);
  renderLeaderboard();

  updateUtcCountdown();
  window.setInterval(updateUtcCountdown, 1000);
}

// Event bindings
btnUndo.addEventListener('click', handleUndo);
btnReset.addEventListener('click', handleReset);
btnHint.addEventListener('click', handleHint);
btnOpenShare.addEventListener('click', openWinModal);
btnCloseWin.addEventListener('click', () => winModal.classList.add('hidden'));
btnCopyShare.addEventListener('click', () => void copyShareText());
btnPostComment.addEventListener('click', () => void postScoreToThread());

btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
btnCloseHelp.addEventListener('click', () => helpModal.classList.add('hidden'));
btnHelpPlay.addEventListener('click', () => helpModal.classList.add('hidden'));

btnSound.addEventListener('click', () => {
  audio.enabled = !audio.enabled;
  elSoundIcon.textContent = audio.enabled ? '🔊' : '🔇';
  showToast(audio.enabled ? 'Synth audio enabled' : 'Synth audio muted');
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    winModal.classList.add('hidden');
    helpModal.classList.add('hidden');
  } else if ((e.key === 'z' || e.key === 'Z') && !e.metaKey) {
    handleUndo();
  } else if (e.key === 'r' || e.key === 'R') {
    handleReset();
  }
});

void init();
