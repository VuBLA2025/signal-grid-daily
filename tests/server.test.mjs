import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createGameApp } from '../src/server/app.ts';
import { createMemoryStorage } from '../src/server/storage.ts';
import { generateDailyPuzzle, solvePuzzle } from '../src/shared/puzzle.ts';

async function withServer(fn) {
  const storage = createMemoryStorage();
  let currentUser = { userKey: 't2_alice', username: 'alice_pcb' };
  const app = createGameApp({
    storage,
    async getSessionInfo() {
      return {
        ...currentUser,
        subredditName: 'SignalGridTest',
        isDevvit: false,
      };
    },
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fn({
      baseUrl,
      setUser: (u) => {
        currentUser = u;
      },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('API init, anti-cheat validation, streak progression, and leaderboard ranking', async () => {
  await withServer(async ({ baseUrl, setUser }) => {
    const date1 = '2026-12-01';
    const date2 = '2026-12-02';

    // 1. /api/init returns deterministic daily puzzle
    const initResp = await fetch(`${baseUrl}/api/init?date=${date1}`);
    assert.equal(initResp.status, 200);
    const initData = await initResp.json();
    assert.equal(initData.dateUtc, date1);
    assert.equal(initData.puzzle.initialTiles.length, 25);
    assert.equal(initData.user.streak, 0);

    // 2. Reject unsolved board submission (server-side verification)
    const badResp = await fetch(`${baseUrl}/api/submit-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateUtc: date1,
        moves: 5,
        elapsedSeconds: 12,
        rotations: initData.puzzle.initialTiles.map((t) => t.rotation),
      }),
    });
    assert.equal(badResp.status, 400);

    // 3. Submit valid solved board for day 1
    const p1 = generateDailyPuzzle(date1);
    const s1 = solvePuzzle(p1);
    const ok1 = await fetch(`${baseUrl}/api/submit-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateUtc: date1,
        moves: p1.parMoves + 1,
        elapsedSeconds: 50,
        rotations: s1.finalTiles.map((t) => t.rotation),
      }),
    });
    assert.equal(ok1.status, 200);
    const ok1Data = await ok1.json();
    assert.equal(ok1Data.user.streak, 1);
    assert.equal(ok1Data.user.totalSolved, 1);
    assert.ok(ok1Data.shareText.includes(date1));

    // 4. Submit consecutive day 2 -> streak increments to 2
    const p2 = generateDailyPuzzle(date2);
    const s2 = solvePuzzle(p2);
    const ok2 = await fetch(`${baseUrl}/api/submit-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateUtc: date2,
        moves: p2.parMoves + 2,
        elapsedSeconds: 60,
        rotations: s2.finalTiles.map((t) => t.rotation),
      }),
    });
    assert.equal(ok2.status, 200);
    const ok2Data = await ok2.json();
    assert.equal(ok2Data.user.streak, 2);
    assert.equal(ok2Data.user.bestStreak, 2);

    // 5. Second player solves day 2 with exact par -> ranks #1 ahead of alice
    setUser({ userKey: 't2_bob', username: 'bob_par' });
    const bobResp = await fetch(`${baseUrl}/api/submit-score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateUtc: date2,
        moves: p2.parMoves,
        elapsedSeconds: 35,
        rotations: s2.finalTiles.map((t) => t.rotation),
      }),
    });
    assert.equal(bobResp.status, 200);

    const lbResp = await fetch(`${baseUrl}/api/leaderboard?date=${date2}`);
    assert.equal(lbResp.status, 200);
    const lbData = await lbResp.json();
    assert.equal(lbData.totalSolvers, 2);
    assert.equal(lbData.entries[0].username, 'bob_par');
    assert.equal(lbData.entries[0].rank, 1);
    assert.equal(lbData.entries[1].username, 'alice_pcb');
    assert.equal(lbData.entries[1].rank, 2);
  });
});
