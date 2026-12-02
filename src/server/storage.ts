import { getParRating, getPreviousUtcDate } from '../shared/puzzle.ts';

export interface ZEntry {
  member: string;
  score: number;
}

export interface StorageAdapter {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  zAdd(key: string, entry: ZEntry): Promise<void>;
  zRange(key: string, start: number, stop: number): Promise<ZEntry[]>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
}

export interface PlayerProfile {
  username: string;
  streak: number;
  bestStreak: number;
  totalSolved: number;
  lastSolvedDate: string | null;
}

export interface DailySolveRecord {
  dateUtc: string;
  username: string;
  moves: number;
  parMoves: number;
  elapsedSeconds: number;
  completedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  moves: number;
  elapsedSeconds: number;
  ratingCode: 'OVERCLOCKED' | 'PAR' | 'CLEAN' | 'LOCKED';
}

export interface DailyStats {
  totalSolvers: number;
  parOrBetterCount: number;
}

export function encodeLeaderboardScore(moves: number, elapsedSeconds: number): number {
  const safeMoves = Math.max(1, Math.min(999, Math.floor(moves)));
  const safeSecs = Math.max(0, Math.min(9999, Math.floor(elapsedSeconds)));
  return safeMoves * 10_000 + safeSecs;
}

export function decodeLeaderboardScore(score: number): {
  moves: number;
  elapsedSeconds: number;
} {
  const moves = Math.floor(score / 10_000);
  const elapsedSeconds = Math.floor(score % 10_000);
  return { moves, elapsedSeconds };
}

export function createMemoryStorage(): StorageAdapter {
  const kv = new Map<string, string>();
  const zsets = new Map<string, Map<string, number>>();

  return {
    async get(key) {
      return kv.get(key);
    },
    async set(key, value) {
      kv.set(key, value);
    },
    async zAdd(key, entry) {
      let set = zsets.get(key);
      if (!set) {
        set = new Map<string, number>();
        zsets.set(key, set);
      }
      set.set(entry.member, entry.score);
    },
    async zRange(key, start, stop) {
      const set = zsets.get(key);
      if (!set) return [];
      const sorted = [...set.entries()]
        .map(([member, score]) => ({ member, score }))
        .sort((a, b) => a.score - b.score || a.member.localeCompare(b.member));
      const end = stop < 0 ? sorted.length + stop + 1 : stop + 1;
      return sorted.slice(Math.max(0, start), Math.max(0, end));
    },
    async zScore(key, member) {
      return zsets.get(key)?.get(member);
    },
    async zCard(key) {
      return zsets.get(key)?.size ?? 0;
    },
  };
}

export interface DevvitRedisLike {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<string>;
  zAdd(key: string, ...members: Array<{ member: string; score: number }>): Promise<number>;
  zRange(
    key: string,
    start: number | string,
    stop: number | string,
    options?: { by?: 'rank' | 'score' | 'lex'; reverse?: boolean }
  ): Promise<Array<{ member: string; score: number }>>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
}

export function createDevvitRedisStorage(client: DevvitRedisLike): StorageAdapter {
  return {
    async get(key) {
      return client.get(key);
    },
    async set(key, value) {
      await client.set(key, value);
    },
    async zAdd(key, entry) {
      await client.zAdd(key, { member: entry.member, score: entry.score });
    },
    async zRange(key, start, stop) {
      return client.zRange(key, start, stop, { by: 'rank', reverse: false });
    },
    async zScore(key, member) {
      return client.zScore(key, member);
    },
    async zCard(key) {
      return client.zCard(key);
    },
  };
}

function profileKey(userKey: string): string {
  return `sgd:profile:${userKey}`;
}

function solveKey(dateUtc: string, userKey: string): string {
  return `sgd:solve:${dateUtc}:${userKey}`;
}

function leaderboardKey(dateUtc: string): string {
  return `sgd:lb:${dateUtc}`;
}

function statsKey(dateUtc: string): string {
  return `sgd:stats:${dateUtc}`;
}

export async function getPlayerProfile(
  storage: StorageAdapter,
  userKey: string,
  username: string
): Promise<PlayerProfile> {
  const raw = await storage.get(profileKey(userKey));
  if (!raw) {
    return {
      username,
      streak: 0,
      bestStreak: 0,
      totalSolved: 0,
      lastSolvedDate: null,
    };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      username,
      streak: Number(parsed.streak ?? 0),
      bestStreak: Number(parsed.bestStreak ?? 0),
      totalSolved: Number(parsed.totalSolved ?? 0),
      lastSolvedDate: parsed.lastSolvedDate ?? null,
    };
  } catch {
    return {
      username,
      streak: 0,
      bestStreak: 0,
      totalSolved: 0,
      lastSolvedDate: null,
    };
  }
}

export async function getExistingSolve(
  storage: StorageAdapter,
  dateUtc: string,
  userKey: string
): Promise<DailySolveRecord | null> {
  const raw = await storage.get(solveKey(dateUtc, userKey));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DailySolveRecord;
  } catch {
    return null;
  }
}

export async function getDailyStats(
  storage: StorageAdapter,
  dateUtc: string
): Promise<DailyStats> {
  const totalSolvers = await storage.zCard(leaderboardKey(dateUtc));
  const raw = await storage.get(statsKey(dateUtc));
  let parOrBetterCount = 0;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { parOrBetterCount?: number };
      parOrBetterCount = Number(parsed.parOrBetterCount ?? 0);
    } catch {
      parOrBetterCount = 0;
    }
  }
  return { totalSolvers, parOrBetterCount };
}

export async function getDailyLeaderboard(
  storage: StorageAdapter,
  dateUtc: string,
  parMoves: number,
  limit = 10
): Promise<LeaderboardEntry[]> {
  const rows = await storage.zRange(leaderboardKey(dateUtc), 0, Math.max(0, limit - 1));
  return rows.map((row, idx) => {
    const { moves, elapsedSeconds } = decodeLeaderboardScore(row.score);
    const rating = getParRating(moves, parMoves);
    return {
      rank: idx + 1,
      username: row.member,
      moves,
      elapsedSeconds,
      ratingCode: rating.code,
    };
  });
}

export async function recordSolve(
  storage: StorageAdapter,
  params: {
    dateUtc: string;
    userKey: string;
    username: string;
    moves: number;
    parMoves: number;
    elapsedSeconds: number;
  }
): Promise<{
  solve: DailySolveRecord;
  profile: PlayerProfile;
  leaderboard: LeaderboardEntry[];
  dailyStats: DailyStats;
}> {
  const { dateUtc, userKey, username, moves, parMoves, elapsedSeconds } = params;
  const existing = await getExistingSolve(storage, dateUtc, userKey);
  const profile = await getPlayerProfile(storage, userKey, username);

  const newScore = encodeLeaderboardScore(moves, elapsedSeconds);
  const prevScore = existing
    ? encodeLeaderboardScore(existing.moves, existing.elapsedSeconds)
    : undefined;

  const isFirstSolveToday = !existing;
  const isImproved = prevScore === undefined || newScore < prevScore;

  const solveRecord: DailySolveRecord =
    !existing || isImproved
      ? {
          dateUtc,
          username,
          moves,
          parMoves,
          elapsedSeconds,
          completedAt: new Date().toISOString(),
        }
      : existing;

  if (isImproved) {
    await storage.set(solveKey(dateUtc, userKey), JSON.stringify(solveRecord));
    await storage.zAdd(leaderboardKey(dateUtc), {
      member: username,
      score: newScore,
    });
  }

  if (isFirstSolveToday) {
    const yesterday = getPreviousUtcDate(dateUtc);
    if (profile.lastSolvedDate === yesterday) {
      profile.streak += 1;
    } else if (profile.lastSolvedDate !== dateUtc) {
      profile.streak = 1;
    }
    profile.bestStreak = Math.max(profile.bestStreak, profile.streak);
    profile.totalSolved += 1;
    profile.lastSolvedDate = dateUtc;
    await storage.set(profileKey(userKey), JSON.stringify(profile));

    if (moves <= parMoves) {
      const currentStats = await getDailyStats(storage, dateUtc);
      await storage.set(
        statsKey(dateUtc),
        JSON.stringify({ parOrBetterCount: currentStats.parOrBetterCount + 1 })
      );
    }
  } else if (existing && existing.moves > parMoves && moves <= parMoves) {
    const currentStats = await getDailyStats(storage, dateUtc);
    await storage.set(
      statsKey(dateUtc),
      JSON.stringify({ parOrBetterCount: currentStats.parOrBetterCount + 1 })
    );
  }

  const [leaderboard, dailyStats] = await Promise.all([
    getDailyLeaderboard(storage, dateUtc, parMoves, 10),
    getDailyStats(storage, dateUtc),
  ]);

  return { solve: solveRecord, profile, leaderboard, dailyStats };
}
