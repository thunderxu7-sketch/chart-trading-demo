import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';

test('refresh, retried decisions, and own share links do not inflate the daily funnel', async ({ request, baseURL }) => {
  test.skip(!process.env.REPLAY_DATABASE_URL || !['localhost','127.0.0.1'].includes(new URL(baseURL!).hostname),
    'Checks the database behind the local test server');
  const sql = postgres(process.env.REPLAY_DATABASE_URL!, { max: 1 });
  const post = async (data: object) => {
    const response = await request.post('/api/replay', { data });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  try {
    const game = await post({ type: 'open' });
    const cookie = (await request.storageState()).cookies.find(c => c.name === 'arc_replay')!;
    const owner = createHash('sha256').update(cookie.value).digest('hex');
    const flags = () => sql`SELECT started, played, finished, via_friend FROM replay_activity WHERE owner_hash = ${owner}`;
    await post({ type: 'open' });
    expect(await flags()).toEqual([{started:true,played:false,finished:false,via_friend:false}]);
    let final;
    for (let step = 0; step < 12; step++) {
      const move = { type:'move', day:game.day, step, action:'hold' };
      final = await post(move);
      await post(move);
    }
    await post({ type:'open', vs:final.result.share });
    expect(await flags()).toEqual([{started:true,played:true,finished:true,via_friend:false}]);
  } finally { await sql.end(); }
});
