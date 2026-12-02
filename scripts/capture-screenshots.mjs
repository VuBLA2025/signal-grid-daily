import express from 'express';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameApp } from '../src/server/app.ts';
import { createMemoryStorage, recordSolve } from '../src/server/storage.ts';
import { generateDailyPuzzle } from '../src/shared/puzzle.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const clientDist = path.join(rootDir, 'dist', 'client');
const assetsDir = path.join(rootDir, 'assets');
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

fs.mkdirSync(assetsDir, { recursive: true });

const targetDate = '2026-12-02';
const puzzle = generateDailyPuzzle(targetDate);
const storage = createMemoryStorage();

const demoPlayers = [
  { userKey: 't2_demo1', username: 'volt_wizard', moves: puzzle.parMoves, elapsedSeconds: 31 },
  { userKey: 't2_demo2', username: 'pcb_runner', moves: puzzle.parMoves, elapsedSeconds: 44 },
  { userKey: 't2_demo3', username: 'relay_cat', moves: puzzle.parMoves + 1, elapsedSeconds: 39 },
  { userKey: 't2_demo4', username: 'copper_trace', moves: puzzle.parMoves + 2, elapsedSeconds: 56 },
  { userKey: 't2_demo5', username: 'grid_spark', moves: puzzle.parMoves + 3, elapsedSeconds: 68 },
];

for (const p of demoPlayers) {
  await recordSolve(storage, {
    dateUtc: targetDate,
    userKey: p.userKey,
    username: p.username,
    moves: p.moves,
    parMoves: puzzle.parMoves,
    elapsedSeconds: p.elapsedSeconds,
  });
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

const server = await new Promise((resolve) => {
  const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
});

const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, bytes: buf.length };
}

async function capture(url, outFile) {
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'sgd-edge-'));
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(
        edgePath,
        [
          '--headless',
          '--disable-gpu',
          '--no-first-run',
          '--no-default-browser-check',
          '--hide-scrollbars',
          '--window-size=1600,900',
          '--force-device-scale-factor=1',
          `--user-data-dir=${tmpProfile}`,
          `--screenshot=${outFile}`,
          url,
        ],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      let stderr = '';
      child.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`Edge timed out on ${url}\nstderr: ${stderr}`));
      }, 20000);
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 && !fs.existsSync(outFile)) {
          reject(new Error(`Edge exited with code ${code}\nstderr: ${stderr}`));
        } else {
          resolve();
        }
      });
    });

    if (!fs.existsSync(outFile)) {
      throw new Error(`Screenshot not created: ${outFile}`);
    }
    return readPngSize(outFile);
  } finally {
    fs.rmSync(tmpProfile, { recursive: true, force: true });
  }
}

try {
  const shot1 = path.join(assetsDir, '01-game-gameplay.png');
  const shot2 = path.join(assetsDir, '02-game-win-share.png');

  const meta1 = await capture(`${baseUrl}/?date=${targetDate}&preview=mid`, shot1);
  console.log('Captured 01-game-gameplay.png:', meta1);

  const meta2 = await capture(`${baseUrl}/?date=${targetDate}&preview=win`, shot2);
  console.log('Captured 02-game-win-share.png:', meta2);
} finally {
  await new Promise((resolve) => server.close(resolve));
}
