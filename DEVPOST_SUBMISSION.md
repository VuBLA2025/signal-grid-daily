# Devpost Submission Kit — Signal Grid Daily

> Ready-to-paste fields for **Reddit's Game of the Day Hackathon** (`https://redditgameofday2026.devpost.com/`).

---

## Project Name
**Signal Grid Daily**

## Tagline (≤ 60 chars)
Route live power through daily 5×5 Reddit circuit puzzles.

---

## Elevator Pitch / Description (Markdown)

### ⚡ What is Signal Grid Daily?
**Signal Grid Daily** is a bite-sized, tactile **5×5 daily circuit-routing logic puzzle** built natively for Reddit using **Devvit Web**.

Every day at **00:00 UTC**, every Redditor gets the **exact same deterministic circuit board**. Tap tiles to rotate copper traces 90° clockwise, route live current from the orange **SRC** emitter through every amber **RLY** capacitor, and lock power into the hexagonal **CORE** reactor—ideally matching or beating today's **Par** move count.

### 🔁 Why It's Built for Daily Reddit Play
- **One Shared Daily Board Worldwide (UTC)**: Deterministic FNV-1a + Mulberry32 PRNG keyed on `YYYY-MM-DD` guarantees everyone on Reddit plays the identical puzzle each day—zero manual content curation required.
- **100% Verified Solvability + Exact Par**: Every generated board passes a constructive circuit-routing pass (main path + live `TEE` relay branches + heatsink obstacles) AND an automated BFS verification solver confirming non-triviality and exact **Par** clicks.
- **Native Reddit Social Loop**:
  - **1-Click Spoiler-Free Emoji Grid Share**: Copy or post a clean 5×5 circuit silhouette (`🟧🟦🟨🟩⬛`) with Issue `#`, Moves/Par, Time, and Streak directly into the post's comment thread—without spoiling a single tile rotation.
  - **Subreddit Daily Leaderboard (Devvit Redis)**: Powered by Redis Sorted Sets (`zAdd` / `zRange`) ranking players by moves first, then speed, with server-side board verification so fake scores are rejected.
  - **Daily UTC Streaks**: Tracks consecutive daily solves and best streaks per Reddit user in Redis.
  - **1-Click Moderator Daily Post Creation**: Custom subreddit menu item (`Create Signal Grid Daily Post`) + `onAppInstall` trigger spin up interactive posts instantly.
- **Zero-Clutter PCB Visual Craft**: Purpose-built dark-mode oscilloscope/PCB aesthetic with custom SVG glowing traces, animated live current flow, smooth cumulative clockwise tile rotation, subtle Web Audio API synth chimes, and full responsiveness from `375px` mobile Reddit feeds up to desktop full-width embeds.

### 🧠 How We Built It
- **Devvit Web (`@devvit/web@0.15.6`)**: Declarative `devvit.json` v1 manifest with custom tall post entrypoint, Express backend bundled into a single self-contained CommonJS `dist/server/index.cjs` via `esbuild`, and native Devvit Redis + Reddit API bindings.
- **Deterministic Shared Engine (`src/shared/puzzle.ts`)**: Pure zero-dependency TypeScript shared across browser client, Devvit Express server (anti-cheat validation), and `node --test` CI suite.
- **Dual Storage Adapter (`src/server/storage.ts`)**: Transparently runs on `@devvit/web/server` Redis inside Reddit while providing an identical in-memory adapter for local preview and automated integration testing.
- **Automated Verification (`npm test`)**: Verified across **48 UTC dates** (including leap day `2028-02-29` and the entire Nov–Dec 2026 hackathon/judging window) that every puzzle is deterministic, non-trivial, and 100% solvable in exact Par moves.

### 🚧 Challenges We Ran Into
1. **Guaranteeing Non-Trivial Daily Solvability**: Randomly scrambled pipe grids easily generate unsolvable boards or accidental 1-click solves. We built a constructive path + branch-spur generator paired with a BFS power evaluator and three strict validation guards (unsolved start, zero 1-click bypasses, verified solution replay).
2. **Smooth 360° CSS Tile Rotation**: Rotating a CSS element from `270deg` back to `0deg` causes an ugly counter-clockwise rewind. Tracking cumulative visual degrees separately from logical `rotation % 4` keeps every tap snappy and clockwise.
3. **Server-Side Anti-Cheat on Devvit Web**: Instead of blindly trusting a client-submitted move count, `/api/submit-score` regenerates today's deterministic puzzle on the server, applies the submitted tile rotations, and verifies `evaluateCircuit(tiles).solved === true` before writing to Devvit Redis.

---

## Built With (Tags)
`devvit`, `devvit-web`, `reddit`, `typescript`, `vite`, `express`, `redis`, `esbuild`, `svg`, `web-audio-api`, `nodejs`

---

## 90-Second Demo Video Script (For Optional <1–2 min Video)

| Time | Visual | Voiceover / Caption |
|---|---|---|
| **0:00 – 0:12** | Open live Reddit test subreddit post showing **Signal Grid Daily** inline. | *"Meet Signal Grid Daily — a 5×5 daily circuit-routing puzzle built natively inside Reddit with Devvit Web."* |
| **0:12 – 0:30** | Click 3–4 tiles, showing smooth 90° clockwise rotation, cyan live current flowing from `SRC`, and amber `RLY` nodes snapping to emerald. | *"Every Redditor gets the exact same UTC puzzle each day. Tap tiles to rotate traces 90 degrees, light up every amber Relay, and route live power into the Core."* |
| **0:30 – 0:45** | Hit `Undo`, trigger `Pulse Hint` (gold highlight on a misaligned tile), then finish the final rotation to trigger **CIRCUIT LOCKED · PAR OPTIMAL**. | *"Stuck? Use Undo or Pulse Hint. Complete the path to lock the circuit and compare your moves against today's verified Par."* |
| **0:45 – 1:05** | Victory modal opens showing `Moves / Par`, `Time`, `Streak`, and the 5×5 emoji grid. Click **Copy Reddit Comment** (or **Post to Thread**) and show the live Leaderboard row updating. | *"Your score is verified server-side, saved to Devvit Redis for streaks and the subreddit leaderboard, and formatted into a spoiler-free emoji grid ready for Reddit comments."* |
| **1:05 – 1:25** | Briefly show `npm test` passing 48+ UTC dates + `devvit.json` + Moderator Menu `Create Signal Grid Daily Post`. | *"Deterministic across every future UTC date, 100% unit-tested, and ready for any subreddit in one click. Play Signal Grid Daily right in the post!"* |
