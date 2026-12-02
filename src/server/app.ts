import express, { type Express, type Request } from 'express';
import {
  CELL_COUNT,
  cloneTiles,
  evaluateCircuit,
  formatShareText,
  generateDailyPuzzle,
  getTodayUtcDate,
  isValidUtcDate,
} from '../shared/puzzle.ts';
import {
  getDailyLeaderboard,
  getDailyStats,
  getExistingSolve,
  getPlayerProfile,
  recordSolve,
  type StorageAdapter,
} from './storage.ts';

export interface SessionInfo {
  userKey: string;
  username: string;
  subredditName: string;
  postId?: string;
  isDevvit: boolean;
}

export interface GameAppDependencies {
  storage: StorageAdapter;
  getSessionInfo: (req: Request) => Promise<SessionInfo>;
  createDailyPost?: () => Promise<{ id: string; url: string; title: string }>;
  postScoreComment?: (postId: string, text: string) => Promise<{ id: string }>;
}

function resolveDateParam(raw: unknown): string {
  if (typeof raw === 'string' && isValidUtcDate(raw)) {
    return raw;
  }
  return getTodayUtcDate();
}

export function createGameApp(deps: GameAppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'signal-grid-daily' });
  });

  app.get('/api/init', async (req, res) => {
    try {
      const dateUtc = resolveDateParam(req.query.date);
      const session = await deps.getSessionInfo(req);
      const puzzle = generateDailyPuzzle(dateUtc);

      const [profile, existingSolve, leaderboard, dailyStats] = await Promise.all([
        getPlayerProfile(deps.storage, session.userKey, session.username),
        getExistingSolve(deps.storage, dateUtc, session.userKey),
        getDailyLeaderboard(deps.storage, dateUtc, puzzle.parMoves, 10),
        getDailyStats(deps.storage, dateUtc),
      ]);

      res.json({
        dateUtc,
        subredditName: session.subredditName,
        isDevvit: session.isDevvit,
        canPostComment: Boolean(session.isDevvit && session.postId && deps.postScoreComment),
        puzzle: {
          dateUtc: puzzle.dateUtc,
          puzzleNumber: puzzle.puzzleNumber,
          size: puzzle.size,
          parMoves: puzzle.parMoves,
          totalRelays: puzzle.totalRelays,
          sourceIndex: puzzle.sourceIndex,
          coreIndex: puzzle.coreIndex,
          initialTiles: puzzle.initialTiles,
        },
        user: profile,
        existingSolve,
        leaderboard,
        dailyStats,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Init failed';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/submit-score', async (req, res) => {
    try {
      const body = req.body as {
        dateUtc?: unknown;
        moves?: unknown;
        elapsedSeconds?: unknown;
        rotations?: unknown;
      };

      const dateUtc = resolveDateParam(body?.dateUtc);
      const moves = Number(body?.moves);
      const elapsedSeconds = Number(body?.elapsedSeconds ?? 0);

      if (!Number.isFinite(moves) || moves < 1 || moves > 999) {
        res.status(400).json({ error: 'Invalid moves value' });
        return;
      }
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > 86400) {
        res.status(400).json({ error: 'Invalid elapsedSeconds value' });
        return;
      }

      const puzzle = generateDailyPuzzle(dateUtc);
      let finalTiles = cloneTiles(puzzle.initialTiles);

      if (Array.isArray(body?.rotations) && body.rotations.length === CELL_COUNT) {
        for (let i = 0; i < CELL_COUNT; i++) {
          const rot = Number(body.rotations[i]);
          if (finalTiles[i].rotatable && Number.isInteger(rot)) {
            finalTiles[i].rotation = ((rot % 4) + 4) % 4;
          }
        }
        const evaluation = evaluateCircuit(finalTiles);
        if (!evaluation.solved) {
          res.status(400).json({ error: 'Submitted board state is not a valid solved circuit' });
          return;
        }
      } else {
        // Reconstruct solved board for share formatting if rotations omitted
        for (let i = 0; i < CELL_COUNT; i++) {
          if (finalTiles[i].rotatable) {
            finalTiles[i].rotation = puzzle.solutionRotations[i];
          }
        }
      }

      const evaluation = evaluateCircuit(finalTiles);
      const session = await deps.getSessionInfo(req);

      const saved = await recordSolve(deps.storage, {
        dateUtc,
        userKey: session.userKey,
        username: session.username,
        moves: Math.floor(moves),
        parMoves: puzzle.parMoves,
        elapsedSeconds: Math.floor(elapsedSeconds),
      });

      const shareText = formatShareText({
        dateUtc,
        puzzleNumber: puzzle.puzzleNumber,
        moves: saved.solve.moves,
        parMoves: puzzle.parMoves,
        elapsedSeconds: saved.solve.elapsedSeconds,
        streak: saved.profile.streak,
        tiles: finalTiles,
        evaluation,
        subredditName: session.subredditName,
      });

      res.json({
        ok: true,
        solve: saved.solve,
        user: saved.profile,
        leaderboard: saved.leaderboard,
        dailyStats: saved.dailyStats,
        shareText,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Score submission failed';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/leaderboard', async (req, res) => {
    try {
      const dateUtc = resolveDateParam(req.query.date);
      const puzzle = generateDailyPuzzle(dateUtc);
      const [entries, dailyStats] = await Promise.all([
        getDailyLeaderboard(deps.storage, dateUtc, puzzle.parMoves, 15),
        getDailyStats(deps.storage, dateUtc),
      ]);

      res.json({
        dateUtc,
        puzzleNumber: puzzle.puzzleNumber,
        parMoves: puzzle.parMoves,
        totalSolvers: dailyStats.totalSolvers,
        parOrBetterCount: dailyStats.parOrBetterCount,
        entries,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Leaderboard failed';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/post-comment', async (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text || text.length > 1000) {
        res.status(400).json({ error: 'Invalid comment text' });
        return;
      }
      const session = await deps.getSessionInfo(req);
      if (!session.isDevvit || !session.postId || !deps.postScoreComment) {
        res.json({
          ok: true,
          mode: 'local-preview',
          message: 'Comment posting is active inside Reddit posts; copied locally.',
        });
        return;
      }

      const comment = await deps.postScoreComment(session.postId, text);
      res.json({ ok: true, mode: 'reddit', commentId: comment.id });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Comment post failed';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/internal/on-app-install', async (_req, res) => {
    try {
      if (!deps.createDailyPost) {
        res.json({ status: 'ok', message: 'Installed (no post creator bound)' });
        return;
      }
      const post = await deps.createDailyPost();
      res.json({
        status: 'success',
        message: `Created Signal Grid Daily post ${post.id}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Install hook failed';
      res.status(500).json({ status: 'error', message: msg });
    }
  });

  app.post('/internal/menu/post-create', async (_req, res) => {
    try {
      if (!deps.createDailyPost) {
        res.status(501).json({ status: 'error', message: 'Post creation unavailable locally' });
        return;
      }
      const post = await deps.createDailyPost();
      res.json({
        navigateTo: post.url,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Post create failed';
      res.status(400).json({ status: 'error', message: msg });
    }
  });

  return app;
}
