export type TileKind = 'source' | 'core' | 'straight' | 'elbow' | 'tee' | 'block';

export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

export const GRID_SIZE = 5;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE;

export interface TileState {
  index: number;
  row: number;
  col: number;
  kind: TileKind;
  /** Unrotated port bitmask (N=1, E=2, S=4, W=8) */
  baseMask: number;
  /** Current clockwise 90-degree rotation count (0..3) */
  rotation: number;
  /** Whether player can rotate this tile */
  rotatable: boolean;
  /** Whether this tile is a mandatory Relay node that must be energized */
  isRelay: boolean;
}

export interface SolutionStep {
  index: number;
  clicks: number;
}

export interface DailyPuzzle {
  dateUtc: string;
  puzzleNumber: number;
  seed: number;
  size: number;
  parMoves: number;
  totalRelays: number;
  sourceIndex: number;
  coreIndex: number;
  initialTiles: TileState[];
  solutionRotations: number[];
  solutionSteps: SolutionStep[];
}

export interface CircuitEvaluation {
  energized: boolean[];
  energizedCount: number;
  coreEnergized: boolean;
  energizedRelays: number;
  totalRelays: number;
  solved: boolean;
  flowEdges: Array<[number, number]>;
}

export interface SharePayload {
  dateUtc: string;
  puzzleNumber: number;
  moves: number;
  parMoves: number;
  elapsedSeconds: number;
  streak: number;
  tiles: TileState[];
  evaluation: CircuitEvaluation;
  subredditName?: string;
}

const LAUNCH_EPOCH_UTC = Date.UTC(2026, 10, 11); // 2026-11-11 (Hackathon Day 1)

export function getTodayUtcDate(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidUtcDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getPreviousUtcDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return getTodayUtcDate(dt);
}

export function getPuzzleNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const ts = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((ts - LAUNCH_EPOCH_UTC) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rotateMaskCW(mask: number, steps: number): number {
  const s = ((steps % 4) + 4) % 4;
  let m = mask & 0xf;
  for (let i = 0; i < s; i++) {
    m =
      ((m & DIR_N) ? DIR_E : 0) |
      ((m & DIR_E) ? DIR_S : 0) |
      ((m & DIR_S) ? DIR_W : 0) |
      ((m & DIR_W) ? DIR_N : 0);
  }
  return m;
}

export function getTileMask(tile: Pick<TileState, 'baseMask' | 'rotation'>): number {
  return rotateMaskCW(tile.baseMask, tile.rotation);
}

export function getRotationPeriod(kind: TileKind): number {
  if (kind === 'straight') return 2;
  if (kind === 'elbow' || kind === 'tee') return 4;
  return 1;
}

export function cloneTiles(tiles: TileState[]): TileState[] {
  return tiles.map((t) => ({ ...t }));
}

export function rotateTileAt(tiles: TileState[], index: number, delta = 1): TileState[] {
  const next = cloneTiles(tiles);
  const tile = next[index];
  if (!tile || !tile.rotatable) return next;
  tile.rotation = (((tile.rotation + delta) % 4) + 4) % 4;
  return next;
}

const DIRS = [
  { dr: -1, dc: 0, bit: DIR_N, opp: DIR_S },
  { dr: 0, dc: 1, bit: DIR_E, opp: DIR_W },
  { dr: 1, dc: 0, bit: DIR_S, opp: DIR_N },
  { dr: 0, dc: -1, bit: DIR_W, opp: DIR_E },
] as const;

function rcToIdx(r: number, c: number): number {
  return r * GRID_SIZE + c;
}

function idxToRc(idx: number): [number, number] {
  return [Math.floor(idx / GRID_SIZE), idx % GRID_SIZE];
}

function dirBitBetween(fromIdx: number, toIdx: number): number {
  const [r1, c1] = idxToRc(fromIdx);
  const [r2, c2] = idxToRc(toIdx);
  if (r2 === r1 - 1 && c2 === c1) return DIR_N;
  if (r2 === r1 && c2 === c1 + 1) return DIR_E;
  if (r2 === r1 + 1 && c2 === c1) return DIR_S;
  if (r2 === r1 && c2 === c1 - 1) return DIR_W;
  return 0;
}

function classifyMask(mask: number): { kind: TileKind; baseMask: number; rotation: number } {
  const STRAIGHT_BASE = DIR_N | DIR_S;
  for (let rot = 0; rot < 2; rot++) {
    if (rotateMaskCW(STRAIGHT_BASE, rot) === mask) {
      return { kind: 'straight', baseMask: STRAIGHT_BASE, rotation: rot };
    }
  }
  const ELBOW_BASE = DIR_N | DIR_E;
  for (let rot = 0; rot < 4; rot++) {
    if (rotateMaskCW(ELBOW_BASE, rot) === mask) {
      return { kind: 'elbow', baseMask: ELBOW_BASE, rotation: rot };
    }
  }
  const TEE_BASE = DIR_N | DIR_E | DIR_W;
  for (let rot = 0; rot < 4; rot++) {
    if (rotateMaskCW(TEE_BASE, rot) === mask) {
      return { kind: 'tee', baseMask: TEE_BASE, rotation: rot };
    }
  }
  throw new Error(`Unsupported tile connection mask: ${mask}`);
}

export function evaluateCircuit(tiles: TileState[]): CircuitEvaluation {
  const energized = new Array<boolean>(CELL_COUNT).fill(false);
  const flowEdges: Array<[number, number]> = [];
  const sourceTile = tiles.find((t) => t.kind === 'source');
  const coreTile = tiles.find((t) => t.kind === 'core');

  const totalRelays = tiles.reduce((acc, t) => acc + (t.isRelay ? 1 : 0), 0);

  if (!sourceTile) {
    return {
      energized,
      energizedCount: 0,
      coreEnergized: false,
      energizedRelays: 0,
      totalRelays,
      solved: false,
      flowEdges,
    };
  }

  const queue: number[] = [sourceTile.index];
  energized[sourceTile.index] = true;

  while (queue.length > 0) {
    const currIdx = queue.shift()!;
    const currTile = tiles[currIdx];
    const currMask = getTileMask(currTile);
    const [r, c] = idxToRc(currIdx);

    for (const d of DIRS) {
      if ((currMask & d.bit) === 0) continue;
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nextIdx = rcToIdx(nr, nc);
      const nextTile = tiles[nextIdx];
      const nextMask = getTileMask(nextTile);
      if ((nextMask & d.opp) === 0) continue;

      if (currIdx < nextIdx) {
        flowEdges.push([currIdx, nextIdx]);
      }

      if (!energized[nextIdx]) {
        energized[nextIdx] = true;
        queue.push(nextIdx);
      }
    }
  }

  let energizedCount = 0;
  let energizedRelays = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (energized[i]) {
      energizedCount++;
      if (tiles[i].isRelay) energizedRelays++;
    }
  }

  const coreEnergized = coreTile ? energized[coreTile.index] : false;
  const solved = coreEnergized && energizedRelays === totalRelays && totalRelays > 0;

  return {
    energized,
    energizedCount,
    coreEnergized,
    energizedRelays,
    totalRelays,
    solved,
    flowEdges,
  };
}

function shuffleInPlace<T>(arr: T[], rand: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildRandomPath(
  sourceIdx: number,
  coreIdx: number,
  targetLen: number,
  rand: () => number
): number[] | null {
  const visited = new Array<boolean>(CELL_COUNT).fill(false);
  const path: number[] = [sourceIdx];
  visited[sourceIdx] = true;
  let stepsBudget = 2500;

  function dfs(curr: number): boolean {
    if (--stepsBudget <= 0) return false;
    if (curr === coreIdx) {
      return path.length >= targetLen;
    }
    if (path.length >= targetLen + 2) return false;

    const [r, c] = idxToRc(curr);
    const neighbors: number[] = [];
    for (const d of DIRS) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
      const nIdx = rcToIdx(nr, nc);
      if (visited[nIdx]) continue;
      if (nIdx === coreIdx && path.length + 1 < targetLen) continue;
      neighbors.push(nIdx);
    }

    shuffleInPlace(neighbors, rand);

    for (const nIdx of neighbors) {
      visited[nIdx] = true;
      path.push(nIdx);
      if (dfs(nIdx)) return true;
      path.pop();
      visited[nIdx] = false;
    }
    return false;
  }

  return dfs(sourceIdx) ? path : null;
}

export function generateDailyPuzzle(dateUtcInput?: string): DailyPuzzle {
  const dateUtc = dateUtcInput && isValidUtcDate(dateUtcInput)
    ? dateUtcInput
    : getTodayUtcDate();
  const puzzleNumber = getPuzzleNumber(dateUtc);
  const seed = fnv1a32(`signal-grid-daily:v1:${dateUtc}`);
  const rand = createMulberry32(seed);

  const edgeCells: number[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (r === 0 || r === GRID_SIZE - 1 || c === 0 || c === GRID_SIZE - 1) {
        edgeCells.push(rcToIdx(r, c));
      }
    }
  }

  for (let attempt = 0; attempt < 80; attempt++) {
    const sourceIdx = edgeCells[Math.floor(rand() * edgeCells.length)];
    const [sr, sc] = idxToRc(sourceIdx);

    const farCandidates = edgeCells.filter((idx) => {
      const [r, c] = idxToRc(idx);
      return Math.abs(r - sr) + Math.abs(c - sc) >= 4;
    });
    const coreIdx = farCandidates[Math.floor(rand() * farCandidates.length)];
    const targetLen = 11 + Math.floor(rand() * 4); // 11..14 tiles on main path

    const mainPath = buildRandomPath(sourceIdx, coreIdx, targetLen, rand);
    if (!mainPath) continue;

    // Build connection masks for circuit cells
    const masks = new Array<number>(CELL_COUNT).fill(0);
    const inCircuit = new Array<boolean>(CELL_COUNT).fill(false);

    for (let i = 0; i < mainPath.length; i++) {
      const idx = mainPath[i];
      inCircuit[idx] = true;
      if (i > 0) {
        const prev = mainPath[i - 1];
        masks[idx] |= dirBitBetween(idx, prev);
        masks[prev] |= dirBitBetween(prev, idx);
      }
    }

    // Try adding 1 branch spur (creating a genuine TEE junction + branch Relay)
    const branchRelayCandidates: number[] = [];
    const interiorPath = mainPath.slice(2, mainPath.length - 2);
    shuffleInPlace(interiorPath, rand);

    let branchLeafIdx: number | null = null;
    for (const parentIdx of interiorPath) {
      const [pr, pc] = idxToRc(parentIdx);
      const offDirs = shuffleInPlace([...DIRS], rand);
      for (const d of offDirs) {
        const nr = pr + d.dr;
        const nc = pc + d.dc;
        if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) continue;
        const leafIdx = rcToIdx(nr, nc);
        if (inCircuit[leafIdx]) continue;

        // Pick a second port for the leaf so it's a valid elbow/straight pointing to edge or unused cell
        const backBit = dirBitBetween(leafIdx, parentIdx);
        const [lr, lc] = idxToRc(leafIdx);
        const secondPortOptions: number[] = [];
        for (const ld of DIRS) {
          if (ld.bit === backBit) continue;
          const tr = lr + ld.dr;
          const tc = lc + ld.dc;
          const outOfBounds = tr < 0 || tr >= GRID_SIZE || tc < 0 || tc >= GRID_SIZE;
          if (outOfBounds || !inCircuit[rcToIdx(tr, tc)]) {
            secondPortOptions.push(ld.bit);
          }
        }
        if (secondPortOptions.length === 0) continue;

        masks[parentIdx] |= d.bit;
        masks[leafIdx] = backBit | secondPortOptions[Math.floor(rand() * secondPortOptions.length)];
        inCircuit[leafIdx] = true;
        branchLeafIdx = leafIdx;
        branchRelayCandidates.push(leafIdx);
        break;
      }
      if (branchLeafIdx !== null) break;
    }

    // Choose 3 or 4 Relay nodes total
    const relaySet = new Set<number>();
    if (branchLeafIdx !== null) {
      relaySet.add(branchLeafIdx);
    }

    const desiredRelays = 3 + (seed % 2); // 3 or 4 relays
    const spacingCount = desiredRelays - relaySet.size;
    const usableInterior = mainPath.slice(1, mainPath.length - 1);
    for (let k = 0; k < spacingCount; k++) {
      const pos = Math.floor(((k + 1) * usableInterior.length) / (spacingCount + 1));
      relaySet.add(usableInterior[Math.min(usableInterior.length - 1, pos)]);
    }

    // Pick 3..4 off-circuit block heatsink cells
    const offCells: number[] = [];
    for (let i = 0; i < CELL_COUNT; i++) {
      if (!inCircuit[i]) offCells.push(i);
    }
    shuffleInPlace(offCells, rand);
    const blockCount = Math.min(offCells.length, 3 + (attempt % 2));
    const blockSet = new Set<number>(offCells.slice(0, blockCount));

    // Construct solved grid
    const solutionTiles: TileState[] = [];
    const solutionRotations: number[] = new Array<number>(CELL_COUNT).fill(0);

    for (let i = 0; i < CELL_COUNT; i++) {
      const [row, col] = idxToRc(i);
      if (i === sourceIdx) {
        solutionTiles.push({
          index: i,
          row,
          col,
          kind: 'source',
          baseMask: masks[i],
          rotation: 0,
          rotatable: false,
          isRelay: false,
        });
      } else if (i === coreIdx) {
        solutionTiles.push({
          index: i,
          row,
          col,
          kind: 'core',
          baseMask: masks[i],
          rotation: 0,
          rotatable: false,
          isRelay: false,
        });
      } else if (inCircuit[i]) {
        const spec = classifyMask(masks[i]);
        solutionRotations[i] = spec.rotation;
        solutionTiles.push({
          index: i,
          row,
          col,
          kind: spec.kind,
          baseMask: spec.baseMask,
          rotation: spec.rotation,
          rotatable: true,
          isRelay: relaySet.has(i),
        });
      } else if (blockSet.has(i)) {
        solutionTiles.push({
          index: i,
          row,
          col,
          kind: 'block',
          baseMask: 0,
          rotation: 0,
          rotatable: false,
          isRelay: false,
        });
      } else {
        // Plausible decoy wire tile
        const roll = rand();
        const kind: TileKind = roll < 0.45 ? 'elbow' : roll < 0.85 ? 'straight' : 'tee';
        const baseMask =
          kind === 'straight'
            ? DIR_N | DIR_S
            : kind === 'elbow'
              ? DIR_N | DIR_E
              : DIR_N | DIR_E | DIR_W;
        const rot = Math.floor(rand() * getRotationPeriod(kind));
        solutionRotations[i] = rot;
        solutionTiles.push({
          index: i,
          row,
          col,
          kind,
          baseMask,
          rotation: rot,
          rotatable: true,
          isRelay: false,
        });
      }
    }

    const solEval = evaluateCircuit(solutionTiles);
    if (!solEval.solved) continue;

    // Scramble a deterministic subset of circuit tiles so exact par is in [8, 12]
    const circuitRotatable = solutionTiles
      .filter((t) => inCircuit[t.index] && t.rotatable)
      .map((t) => t.index);
    shuffleInPlace(circuitRotatable, rand);

    // Prioritize relays first so players must actively lock relays in
    circuitRotatable.sort((a, b) => Number(relaySet.has(b)) - Number(relaySet.has(a)));

    const initialTiles = cloneTiles(solutionTiles);
    const solutionSteps: SolutionStep[] = [];
    let parMoves = 0;
    const targetPar = 8 + (seed % 5); // 8..12 moves

    for (const idx of circuitRotatable) {
      if (parMoves >= targetPar) break;
      const tile = initialTiles[idx];
      const period = getRotationPeriod(tile.kind);
      const remaining = targetPar - parMoves;
      let clicksToSolve: number;
      if (period === 2) {
        clicksToSolve = 1;
      } else {
        const maxC = Math.min(3, remaining);
        // Bias toward 1 or 2 clicks for snappy tactical feel
        clicksToSolve = maxC === 1 ? 1 : rand() < 0.55 ? 1 : Math.min(2, maxC);
      }
      // Rotate backwards by clicksToSolve so clockwise clicking clicksToSolve times restores solution
      tile.rotation = (((solutionRotations[idx] - clicksToSolve) % 4) + 4) % 4;
      parMoves += clicksToSolve;
      solutionSteps.push({ index: idx, clicks: clicksToSolve });
    }

    if (parMoves < 6 || parMoves > 14) continue;

    // Guard 1: Initial state must NOT be solved and Core must NOT be energized
    const startEval = evaluateCircuit(initialTiles);
    if (startEval.solved || startEval.coreEnergized) continue;

    // Guard 2: No single 1-click rotation should solve the puzzle
    let trivialSolve = false;
    for (let i = 0; i < CELL_COUNT; i++) {
      if (!initialTiles[i].rotatable) continue;
      const testGrid = rotateTileAt(initialTiles, i, 1);
      if (evaluateCircuit(testGrid).solved) {
        trivialSolve = true;
        break;
      }
    }
    if (trivialSolve) continue;

    // Guard 3: Verify exact solutionSteps solve the puzzle
    let verifyGrid = cloneTiles(initialTiles);
    for (const step of solutionSteps) {
      verifyGrid = rotateTileAt(verifyGrid, step.index, step.clicks);
    }
    if (!evaluateCircuit(verifyGrid).solved) continue;

    return {
      dateUtc,
      puzzleNumber,
      seed,
      size: GRID_SIZE,
      parMoves,
      totalRelays: solEval.totalRelays,
      sourceIndex: sourceIdx,
      coreIndex: coreIdx,
      initialTiles,
      solutionRotations,
      solutionSteps,
    };
  }

  throw new Error(`Failed to generate daily puzzle for ${dateUtc}`);
}

export function solvePuzzle(puzzle: DailyPuzzle): {
  moves: number[];
  finalTiles: TileState[];
  evaluation: CircuitEvaluation;
} {
  const moves: number[] = [];
  let tiles = cloneTiles(puzzle.initialTiles);

  for (const step of puzzle.solutionSteps) {
    for (let c = 0; c < step.clicks; c++) {
      moves.push(step.index);
      tiles = rotateTileAt(tiles, step.index, 1);
    }
  }

  return {
    moves,
    finalTiles: tiles,
    evaluation: evaluateCircuit(tiles),
  };
}

export function getParRating(moves: number, parMoves: number): {
  code: 'OVERCLOCKED' | 'PAR' | 'CLEAN' | 'LOCKED';
  label: string;
  deltaLabel: string;
} {
  const delta = moves - parMoves;
  if (delta < 0) {
    return { code: 'OVERCLOCKED', label: 'OVERCLOCKED', deltaLabel: `${delta} under par` };
  }
  if (delta === 0) {
    return { code: 'PAR', label: 'PAR OPTIMAL', deltaLabel: 'exact par' };
  }
  if (delta <= 3) {
    return { code: 'CLEAN', label: 'CLEAN ROUTE', deltaLabel: `+${delta} over par` };
  }
  return { code: 'LOCKED', label: 'CIRCUIT LOCKED', deltaLabel: `+${delta} over par` };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildEmojiGrid(tiles: TileState[], evaluation: CircuitEvaluation): string {
  const rows: string[] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    let line = '';
    for (let c = 0; c < GRID_SIZE; c++) {
      const idx = rcToIdx(r, c);
      const t = tiles[idx];
      const live = evaluation.energized[idx];
      if (t.kind === 'source') {
        line += '🟧';
      } else if (t.kind === 'core') {
        line += live ? '🟩' : '⬜';
      } else if (t.isRelay) {
        line += live ? '🟨' : '🟫';
      } else if (t.kind === 'block') {
        line += '⬛';
      } else {
        line += live ? '🟦' : '⬛';
      }
    }
    rows.push(line);
  }
  return rows.join('\n');
}

export function formatShareText(payload: SharePayload): string {
  const rating = getParRating(payload.moves, payload.parMoves);
  const grid = buildEmojiGrid(payload.tiles, payload.evaluation);
  const timeStr = formatDuration(payload.elapsedSeconds);
  const streakPart = payload.streak > 0 ? ` · 🔥 ${payload.streak}d streak` : '';
  const subFooter = payload.subredditName
    ? `Play today's circuit on r/${payload.subredditName}`
    : `Can you match par? Play Signal Grid Daily in this post!`;

  return [
    `⚡ Signal Grid Daily #${payload.puzzleNumber} (${payload.dateUtc})`,
    `${payload.moves}/${payload.parMoves} moves (${rating.label}) · ⏱️ ${timeStr}${streakPart}`,
    '',
    grid,
    '',
    subFooter,
  ].join('\n');
}
