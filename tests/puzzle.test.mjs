import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL_COUNT,
  GRID_SIZE,
  buildEmojiGrid,
  evaluateCircuit,
  formatDuration,
  formatShareText,
  generateDailyPuzzle,
  getParRating,
  getPreviousUtcDate,
  getPuzzleNumber,
  isValidUtcDate,
  rotateTileAt,
  solvePuzzle,
} from '../src/shared/puzzle.ts';

function addDaysUtc(startDateStr, days) {
  const [y, m, d] = startDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

test('UTC date helpers handle boundaries and leap years cleanly', () => {
  assert.equal(isValidUtcDate('2026-12-02'), true);
  assert.equal(isValidUtcDate('2028-02-29'), true);
  assert.equal(isValidUtcDate('2026-02-29'), false);
  assert.equal(isValidUtcDate('not-a-date'), false);
  assert.equal(getPreviousUtcDate('2026-01-01'), '2025-12-31');
  assert.equal(getPreviousUtcDate('2026-12-02'), '2026-12-01');
  assert.equal(getPuzzleNumber('2026-11-11'), 1);
  assert.equal(getPuzzleNumber('2026-12-02'), 22);
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(125), '02:05');
});

test('Daily puzzle generation is strictly deterministic per UTC date', () => {
  const a = generateDailyPuzzle('2026-12-02');
  const b = generateDailyPuzzle('2026-12-02');
  const c = generateDailyPuzzle('2026-12-03');

  assert.deepEqual(a, b);
  assert.notEqual(a.seed, c.seed);
  assert.notDeepEqual(
    a.initialTiles.map((t) => `${t.kind}:${t.rotation}:${t.isRelay}`),
    c.initialTiles.map((t) => `${t.kind}:${t.rotation}:${t.isRelay}`)
  );
});

test('45+ consecutive UTC dates (plus leap day) are 100% solvable with exact verified par moves', () => {
  const testDates = [];
  for (let i = 0; i < 45; i++) {
    testDates.push(addDaysUtc('2026-11-11', i));
  }
  testDates.push('2027-01-01', '2028-02-29', '2028-03-01');

  for (const dateUtc of testDates) {
    const puzzle = generateDailyPuzzle(dateUtc);
    assert.equal(puzzle.dateUtc, dateUtc);
    assert.equal(puzzle.size, GRID_SIZE);
    assert.equal(puzzle.initialTiles.length, CELL_COUNT);
    assert.ok(puzzle.totalRelays >= 3 && puzzle.totalRelays <= 4, `${dateUtc}: relays=${puzzle.totalRelays}`);
    assert.ok(puzzle.parMoves >= 6 && puzzle.parMoves <= 14, `${dateUtc}: par=${puzzle.parMoves}`);

    // Must not start already solved or with Core already energized
    const initialEval = evaluateCircuit(puzzle.initialTiles);
    assert.equal(initialEval.solved, false, `${dateUtc}: must not start solved`);
    assert.equal(initialEval.coreEnergized, false, `${dateUtc}: core must not start energized`);

    // Must not be trivially solvable in 1 rotation
    for (let i = 0; i < CELL_COUNT; i++) {
      if (!puzzle.initialTiles[i].rotatable) continue;
      const oneClick = rotateTileAt(puzzle.initialTiles, i, 1);
      assert.equal(
        evaluateCircuit(oneClick).solved,
        false,
        `${dateUtc}: tile ${i} trivially solved puzzle in 1 click`
      );
    }

    // Verified solver must solve in exact parMoves clicks
    const solved = solvePuzzle(puzzle);
    assert.equal(solved.moves.length, puzzle.parMoves, `${dateUtc}: solver moves must equal parMoves`);
    assert.equal(solved.evaluation.solved, true, `${dateUtc}: solver output must be solved`);
    assert.equal(solved.evaluation.coreEnergized, true, `${dateUtc}: core must be energized`);
    assert.equal(
      solved.evaluation.energizedRelays,
      puzzle.totalRelays,
      `${dateUtc}: all relays must be energized`
    );
  }
});

test('Par rating labels match move deltas accurately', () => {
  assert.equal(getParRating(7, 9).code, 'OVERCLOCKED');
  assert.equal(getParRating(9, 9).code, 'PAR');
  assert.equal(getParRating(11, 9).code, 'CLEAN');
  assert.equal(getParRating(15, 9).code, 'LOCKED');
});

test('Spoiler-free emoji share grid and Reddit comment text format cleanly', () => {
  const puzzle = generateDailyPuzzle('2026-12-02');
  const solved = solvePuzzle(puzzle);

  const emojiGrid = buildEmojiGrid(solved.finalTiles, solved.evaluation);
  const rows = emojiGrid.split('\n');
  assert.equal(rows.length, 5);
  for (const row of rows) {
    assert.equal([...row].length, 5, `Row "${row}" should have 5 emoji cells`);
  }
  assert.ok(emojiGrid.includes('🟧'), 'Share grid includes Source');
  assert.ok(emojiGrid.includes('🟩'), 'Share grid includes energized Core');
  assert.ok(emojiGrid.includes('🟨'), 'Share grid includes energized Relays');

  const text = formatShareText({
    dateUtc: puzzle.dateUtc,
    puzzleNumber: puzzle.puzzleNumber,
    moves: puzzle.parMoves,
    parMoves: puzzle.parMoves,
    elapsedSeconds: 42,
    streak: 4,
    tiles: solved.finalTiles,
    evaluation: solved.evaluation,
    subredditName: 'SignalGridDaily',
  });

  assert.ok(text.includes(`Signal Grid Daily #${puzzle.puzzleNumber} (2026-12-02)`));
  assert.ok(text.includes(`${puzzle.parMoves}/${puzzle.parMoves} moves (PAR OPTIMAL)`));
  assert.ok(text.includes('00:42'));
  assert.ok(text.includes('🔥 4d streak'));
  assert.ok(text.includes('r/SignalGridDaily'));
});
