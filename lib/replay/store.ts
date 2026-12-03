import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import postgres from 'postgres';
import archive from '@/data/replay/btc-2024-11.json';
import { CONTEXT, ROUNDS, simulate, type Action, type Bar, type Game } from './model';

const globalDb = globalThis as typeof globalThis & { replayDb?: ReturnType<typeof postgres> };
function database() {
  const url = process.env.REPLAY_DATABASE_URL;
  if (!url) throw new Error('Missing REPLAY_DATABASE_URL');
  return globalDb.replayDb ??= postgres(url, { max: 4, idle_timeout: 20, connect_timeout: 15 });
}
export class GameError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type Command = { type: 'open' | 'move'; day?: string; vs?: string; step?: number; action?: Action };
export const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
const STRIDE = CONTEXT + ROUNDS;
const COUNT = Math.floor(archive.bars.length / STRIDE);
type Run = { share_id: string; day: string; actions: Action[] };
export async function play(token: string, cmd: Command): Promise<Game> {
  const owner = createHash('sha256').update(token).digest('hex');
  return database().begin(async tx => {
    let peer: Run | undefined;
    if (cmd.vs) {
      [peer] = await tx<Run[]>`SELECT share_id, day::text, actions FROM replay_runs
        WHERE share_id = ${cmd.vs} AND cardinality(actions) = ${ROUNDS}`;
      if (!peer) throw new GameError(404, '找不到这份已完成的挑战。');
    }
    const current = today();
    const day = peer?.day ?? cmd.day ?? current;
    if (cmd.day && cmd.day !== day) throw new GameError(400, '挑战日期与链接不符。');

    let started = false;
    let played = false;
    // Only today's session or a finished friend's challenge can create a run.
    if (cmd.type === 'open' && (day === current || peer)) {
      const dayNumber = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400_000);
      // 37 and 120 are coprime, so the edition visits every scenario before repeating.
      const scenario = dayNumber * 37 % COUNT;
      await tx`INSERT INTO replay_days (day, scenario) VALUES (${day}, ${scenario}) ON CONFLICT DO NOTHING`;
      const inserted = await tx`INSERT INTO replay_runs (owner_hash, day, share_id) VALUES (${owner}, ${day}, ${randomUUID()})
        ON CONFLICT (owner_hash, day) DO NOTHING RETURNING 1`;
      started = inserted.length === 1;
    }
    const [run] = await tx<(Run & { scenario: number })[]>`SELECT r.actions, r.share_id, r.day::text, d.scenario
      FROM replay_runs r JOIN replay_days d USING (day)
      WHERE r.owner_hash = ${owner} AND r.day = ${day} FOR UPDATE OF r`;
    if (!run) throw new GameError(404, '当前浏览器没有这一天的挑战记录。');
    const start = run.scenario * STRIDE;
    const bars = archive.bars.slice(start, start + STRIDE) as Bar[];
    const actions = run.actions;
    if (cmd.type === 'move') {
      const step = cmd.step!, action = cmd.action!;
      if (step < actions.length && actions[step] === action) {
        // Safe replay of an acknowledged move, e.g. after a dropped response.
      } else {
        if (step !== actions.length || step >= ROUNDS) throw new GameError(409, '进度已变化，请重新读取本局。');
        const { sats } = simulate(bars, actions);
        if ((action === 'sell' && !sats) || (action === 'buy' && sats > 0))
          throw new GameError(409, '当前持仓无法执行此操作。');
        await tx`UPDATE replay_runs SET actions = array_append(actions, ${action}::text)
          WHERE owner_hash = ${owner} AND day = ${day}`;
        actions.push(action);
        played = true;
      }
    }
    const { cash, sats, wealth, benchmark } = simulate(bars, actions);
    const finished = actions.length === ROUNDS;
    const viaFriend = cmd.type === 'open' && !!peer && peer.share_id !== run.share_id;
    if (started || played || viaFriend) {
      await tx`INSERT INTO replay_activity AS a (owner_hash, started, played, finished, via_friend)
        VALUES (${owner}, ${started}, ${played}, ${played && finished}, ${viaFriend})
        ON CONFLICT (owner_hash, activity_day) DO UPDATE SET
          started = a.started OR excluded.started, played = a.played OR excluded.played,
          finished = a.finished OR excluded.finished, via_friend = a.via_friend OR excluded.via_friend
        WHERE (excluded.started AND NOT a.started) OR (excluded.played AND NOT a.played)
          OR (excluded.finished AND NOT a.finished) OR (excluded.via_friend AND NOT a.via_friend)`;
    }
    const time = (offset: number) => new Date(archive.start + (start + offset) * 900_000).toISOString();
    const history = await tx<{ day: string; steps: number }[]>`SELECT day::text, cardinality(actions) AS steps
      FROM replay_runs WHERE owner_hash = ${owner} AND day <> ${day} ORDER BY day DESC LIMIT 7`;
    return { day, history, bars: bars.slice(0, CONTEXT + actions.length), actions, cash, sats,
      result: finished ? { day, from: time(0), to: time(STRIDE), wealth, benchmark, share: run.share_id } : null,
      opponent: finished && peer && peer.share_id !== run.share_id
        ? { actions: peer.actions, wealth: simulate(bars, peer.actions).wealth } : null };
  });
}
