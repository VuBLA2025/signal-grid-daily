import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { getPuzzleNumber, getTodayUtcDate } from '../shared/puzzle.ts';
import { createGameApp } from './app.ts';
import { createDevvitRedisStorage } from './storage.ts';

async function createDailyPostInSubreddit() {
  const subredditName = context.subredditName;
  if (!subredditName) {
    throw new Error('Missing subredditName in Devvit context');
  }
  const dateUtc = getTodayUtcDate();
  const num = getPuzzleNumber(dateUtc);
  const title = `⚡ Signal Grid Daily #${num} (${dateUtc}) — Route the Circuit!`;

  const post = await reddit.submitCustomPost({
    subredditName,
    title,
  });

  return {
    id: post.id,
    url: `https://reddit.com/r/${subredditName}/comments/${post.id}`,
    title,
  };
}

const app = createGameApp({
  storage: createDevvitRedisStorage(redis),
  async getSessionInfo() {
    let username = 'guest_engineer';
    try {
      const current = await reddit.getCurrentUsername();
      if (current) username = current;
    } catch {
      // Logged-out viewers still get full playable daily puzzle
    }

    const userKey = context.userId ?? `anon:${username}`;
    return {
      userKey,
      username,
      subredditName: context.subredditName ?? 'SignalGridDaily',
      postId: context.postId,
      isDevvit: true,
    };
  },
  createDailyPost: createDailyPostInSubreddit,
  async postScoreComment(postId, text) {
    const comment = await reddit.submitComment({
      id: postId as `t3_${string}`,
      text,
      runAs: 'USER',
    });
    return { id: comment.id };
  },
});

const server = createServer(app);
const port = getServerPort();

server.on('error', (err) => {
  console.error('Signal Grid Daily server error:', err);
});

server.listen(port);
