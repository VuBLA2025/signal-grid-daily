# ⚡ Signal Grid Daily

A deterministic **5×5 daily circuit-routing puzzle game** built natively for Reddit using **Devvit Web** (`@devvit/web` v0.15.6).

Every player on Reddit gets the **exact same UTC daily puzzle** with a **mathematically verified solver** guaranteeing 100% solvability and an exact Par move target.

## How It Plays

1. **Rotate traces** — Tap or click any rotatable circuit tile (`Straight`, `Elbow`, `Tee`) to spin it **90° clockwise**.
2. **Energize every Relay** — Live power flows instantaneously from the fixed orange **SRC** emitter through connected cyan traces. Every amber **RLY** capacitor node must light up.
3. **Lock the Core** — Route power into the hexagonal **CORE** reactor while all Relays are active to lock today's circuit.
4. **Beat Par & Share** — Compare your move count against today's **Par**, climb the subreddit's daily **Devvit Redis** leaderboard, preserve your UTC daily **streak**, and copy/post a **spoiler-free 5×5 emoji grid** directly into the Reddit comments.

## Tech Stack

- **Platform**: Reddit Devvit Web (`devvit.json` v1 schema, `@devvit/web@0.15.6`)
- **Frontend**: TypeScript + Vite + Custom SVG Circuit Renderer + Web Audio API tactile synth
- **Backend**: Express + `@devvit/web/server` (`createServer`, `getServerPort`, `redis`, `reddit`, `context`) bundled into a self-contained CommonJS bundle (`dist/server/index.cjs`)
- **Core Engine**: Pure deterministic TypeScript (`src/shared/puzzle.ts`) using FNV-1a + Mulberry32 PRNG + BFS live-current evaluator + constructive circuit generator with automated solver verification
- **Testing**: Built-in `node --test` suite (`tests/puzzle.test.mjs`, `tests/server.test.mjs`) verifying determinism, non-triviality, and 100% solvability across 48+ UTC dates (including leap days) plus full API/anti-cheat/leaderboard integration tests.

## Commands

```bash
# Install dependencies
npm install

# Typecheck TypeScript
npm run typecheck

# Build Devvit Web client (dist/client) and server bundle (dist/server/index.cjs)
npm run build

# Run unit & API integration tests (Node v22+ / v26)
npm test

# Run local standalone preview server (with in-memory Redis mock)
npm run preview
# Open http://127.0.0.1:4173
```

## Devvit Web Architecture

| Path | Role |
|---|---|
| `devvit.json` | Devvit Web v1 manifest (`post.dir`, `server.entry`, `permissions.redis`, `permissions.reddit`, moderator menu + `onAppInstall` trigger) |
| `src/shared/puzzle.ts` | Deterministic UTC puzzle generator, BFS power evaluator, solver, par rating, and spoiler-free emoji formatter |
| `src/client/` | Responsive dark-mode PCB UI (`375px` mobile Reddit embed through `1600px` desktop) |
| `src/server/storage.ts` | Dual storage adapter: Devvit Redis (`@devvit/web/server`) in production + in-memory adapter for local preview/tests |
| `src/server/app.ts` | Shared Express routes (`/api/init`, `/api/submit-score`, `/api/leaderboard`, `/api/post-comment`, `/internal/*`) with server-side solution verification |
| `src/server/index.ts` | Devvit Web server bootstrap (`createServer`, `getServerPort`, `redis`, `reddit`, `context`) |
