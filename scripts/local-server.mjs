import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameApp } from '../src/server/app.ts';
import { createMemoryStorage, recordSolve } from '../src/server/storage.ts';
import { generateDailyPuzzle, getTodayUtcDate } from '../src/shared/puzzle.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const clientDist = path.join(rootDir, 'dist', 'client');

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const seedDemo = process.env.SEED_DEMO !== '0';

const storage = createMemoryStorage();

if (seedDemo) {
  const datesToSeed = new Set([getTodayUtcDate(), '2026-12-02']);
  for (const dateUtc of datesToSeed) {
    const puzzle = generateDailyPuzzle(dateUtc);
    const demoPlayers = [
      { userKey: 't2_demo1', username: 'volt_wizard', moves: puzzle.parMoves, elapsedSeconds: 31 },
      { userKey: 't2_demo2', username: 'pcb_runner', moves: puzzle.parMoves, elapsedSeconds: 44 },
      { userKey: 't2_demo3', username: 'relay_cat', moves: puzzle.parMoves + 1, elapsedSeconds: 39 },
      { userKey: 't2_demo4', username: 'copper_trace', moves: puzzle.parMoves + 2, elapsedSeconds: 56 },
      { userKey: 't2_demo5', username: 'grid_spark', moves: puzzle.parMoves + 3, elapsedSeconds: 68 },
    ];
    for (const p of demoPlayers) {
      await recordSolve(storage, {
        dateUtc,
        userKey: p.userKey,
        username: p.username,
        moves: p.moves,
        parMoves: puzzle.parMoves,
        elapsedSeconds: p.elapsedSeconds,
      });
    }
  }
}

const app = createGameApp({
  storage,
  async getSessionInfo() {
    return {
      userKey: 't2_local_dev',
      username: 'signal_tester',
      subredditName: 'SignalGridDaily',
      isDevvit: false,
    };
  },
});

app.use(express.static(clientDist));

app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

const server = app.listen(port, host, () => {
  console.log(`Signal Grid Daily local preview running at http://${host}:${port}`);
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
