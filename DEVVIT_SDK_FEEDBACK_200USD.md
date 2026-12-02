# Devvit Web Developer Experience Feedback (`@devvit/web@0.15.6` / `devvit@0.15.6`)

> Prepared for **Reddit's Game of the Day Hackathon — Feedback Awards (`5 × $200`)**.
> Every observation below comes directly from inspecting the `@devvit/web@0.15.6` package, `config-file.v1.json` schema, and building/testing **Signal Grid Daily** on Windows 11 + Node v26.13.1 + npm 11.20.0.

---

## 1. JSDoc vs. TypeScript Method Casing Mismatch in `@devvit/redis`
- **Where**: `node_modules/@devvit/redis/types/redis.d.ts` (lines 294, 319, 384, 435, 1093)
- **What happened**: While integrating sorted-set leaderboards (`zAdd`, `zRange`, `zScore`, `zCard`), the inline JSDoc `@example` blocks inside `redis.d.ts` still show lowercase legacy method names (`context.redis.zadd(...)`, `context.redis.zcard(...)`, `context.redis.zscore(...)`, `context.redis.zrange(...)`) and reference `context.redis`, whereas the actual `@devvit/web/server` export is top-level `redis` with camelCase methods (`redis.zAdd`, `redis.zRange`, `redis.zScore`, `redis.zCard`).
- **Impact**: Developers (and IDE hover docs) copying snippets from type tooltips hit immediate compile errors.
- **Concrete Suggestion**: Update `@devvit/redis` JSDoc examples to match camelCase method names and `@devvit/web/server` top-level `import { redis } from '@devvit/web/server'` usage, and add a tiny doc-test check in CI to validate JSDoc examples against `tsc`.

## 2. Missing Local Standalone Dev Mode (`devvit dev --local`) for Automated & Visual QA
- **Where**: `devvit playtest` workflow
- **What happened**: Testing a Devvit Web app end-to-end currently requires OAuth login + a live test subreddit via `devvit playtest`. When running automated unit/integration tests (`node --test`), CI pipelines, or headless browser layout checks (375px mobile + 1600×900 desktop), there is no official local mock harness for `@devvit/web/server` (`redis`, `context`, `reddit`).
- **Workaround we had to build**: We abstracted Redis behind a custom `StorageAdapter` (`src/server/storage.ts`) with an in-memory fallback and created a dedicated `scripts/local-server.mjs` Express wrapper so we could test `/api/init`, `/api/submit-score`, `/api/leaderboard`, and headless screenshots locally without touching Reddit.
- **Concrete Suggestion**: Ship an official `@devvit/web/testing` helper (or `devvit dev --local` flag) that provides an in-memory Redis implementation, mock `context` (`userId`, `subredditName`, `postId`), and serves `post.dir` + `/api/*` locally on `localhost`. This would make CI testing and responsive UI QA effortless for every game team.

## 3. Single-File CJS Server Bundle Size Bloat (4.4 MB for a ~150-Line Express Server)
- **Where**: `https://developers.reddit.com/schema/config-file.v1.json` → `server.entry`
- **What happened**: The v1 schema requires `server.entry` to be *"a self-contained JavaScript file except for standard Node.js API imports in CommonJS format."* Bundling our minimal Express backend + `@devvit/web/server` via `esbuild` produced a **4.4 MB** `dist/server/index.cjs` even though our app only calls 5 Redis methods and 3 Reddit methods. The bulk comes from `@devvit/protos` protobuf definitions not tree-shaking cleanly when pulled through the barrel export `@devvit/web/server` under CommonJS.
- **Concrete Suggestion**:
  1. Offer subpath exports like `@devvit/web/server/redis`, `@devvit/web/server/reddit`, and `@devvit/web/server/http` with `"sideEffects": false` so bundlers drop unused payment/media/realtime/modmail protos.
  2. Support ESM (`index.mjs`) or runtime-provided `@devvit/web/server` externals in the Devvit server sandbox to cut upload times and cold-start parsing.

## 4. `devvit.json` Entrypoint `height` Lacks Explicit Viewport Pixel Specs in Schema
- **Where**: `https://developers.reddit.com/schema/config-file.v1.json` → `$defs.Entrypoint.properties.height`
- **What happened**: The schema defines `height: "short" | "regular" | "tall"` with the note *"Height is only applicable when app is shown inline and ignored when expanded"*, without documenting approximate pixel heights (e.g., `~320px` / `~512px` / `~620px`) or aspect ratio budgets across iOS, Android, and desktop web feeds.
- **Impact**: For daily puzzle games (where avoiding an awkward inner scrollbar inside the Reddit feed card is critical for visual craft), developers have to guess safe vertical heights until they upload and inspect on multiple devices.
- **Concrete Suggestion**: Document target inline pixel height ranges (desktop + mobile) directly in the `config-file.v1.json` schema descriptions and provide a viewport preset bar (`Inline Short`, `Inline Tall`, `Expanded Mobile`, `Expanded Desktop`) in Devvit's local preview / playtest UI.

## 5. Windows PowerShell + npm 11 Friction (`allowScripts` & `npm.ps1`)
- **Where**: Windows 11 + Node v26.13.1 + npm 11.20.0
- **What happened**:
  - Installing `devvit@0.15.6` and `@devvit/web@0.15.6` with npm 11 triggers `npm warn install-scripts` for `esbuild` and `protobufjs`, which can confuse newer developers on clean Windows machines.
  - Several transitive dependencies inside `devvit@0.15.6` emit deprecation warnings (`inflight@1.0.6`, `glob@7.2.3`, `whatwg-encoding@3.1.1`, `http-call@5.3.0`).
- **Concrete Suggestion**: Audit `devvit` CLI transitive dependencies (`glob`, `http-call`) for a cleaner install experience, and include a 2-line Windows troubleshooting callout in the Quickstart docs for PowerShell ExecutionPolicy and Node LTS compatibility.

---

## What Worked Really Well (Keep Doing This!)
- **Unified `devvit.json` JSON Schema (`config-file.v1.json`)**: Having a live, strictly typed JSON Schema URL with clear `additionalProperties: false` rules, `name` regex validation (`^[a-z][a-z0-9-]*$`, 3–20 chars), and declarative `menu` / `triggers` made configuration completely unambiguous compared to older Devvit Blocks boilerplate.
- **Bring-Your-Own Web Stack (`Vite` + `Express` + `@devvit/web/server`)**: Being able to ship a crisp 15 kB gzipped Vite client + standard Express routes + built-in Redis without provisioning external databases or auth tokens is a huge win for solo hackathon builders.
