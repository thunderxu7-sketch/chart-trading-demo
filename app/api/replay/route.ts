import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { GameError, play, type Command } from '@/lib/replay/store';
import { ROUNDS } from '@/lib/replay/model';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { 'Cache-Control': 'private, no-store' };
function valid(cmd: Command) {
  if (!cmd || (cmd.type !== 'open' && cmd.type !== 'move')) return false;
  if (cmd.vs !== undefined && (typeof cmd.vs !== 'string' || !UUID.test(cmd.vs))) return false;
  if (cmd.day !== undefined && (typeof cmd.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(cmd.day)
    || !Number.isFinite(Date.parse(cmd.day)) || new Date(cmd.day).toISOString().slice(0, 10) !== cmd.day)) return false;
  return cmd.type === 'open' || (cmd.day !== undefined && Number.isInteger(cmd.step) && cmd.step! >= 0
    && cmd.step! < ROUNDS && ['buy', 'sell', 'hold'].includes(cmd.action!));
}
export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (!req.headers.get('content-type')?.startsWith('application/json') ||
    (origin && URL.canParse(origin) && new URL(origin).host !== req.headers.get('host')) ||
    (origin && !URL.canParse(origin))) {
    return NextResponse.json({ error: '请求来源或格式有误。' }, { status: 403, headers });
  }
  const cmd = await req.json().catch(() => null);
  if (!valid(cmd)) return NextResponse.json({ error: '挑战参数有误。' }, { status: 400, headers });
  const cookie = req.cookies.get('arc_replay')?.value;
  const known = !!cookie && UUID.test(cookie);
  if (cmd.type === 'move' && !known)
    return NextResponse.json({ error: '会话已失效，请重新打开挑战。' }, { status: 401, headers });
  const token = known ? cookie : randomUUID();
  try {
    const view = await play(token, cmd);
    const res = NextResponse.json(view, { headers });
    if (!known) res.cookies.set('arc_replay', token, { httpOnly: true, sameSite: 'lax', path: '/api/replay',
      secure: req.nextUrl.protocol === 'https:' || process.env.RENDER_EXTERNAL_URL?.startsWith('https://') || process.env.SITE_URL?.startsWith('https://'), maxAge: 86400 * 180 });
    return res;
  } catch (err) {
    if (err instanceof GameError) return NextResponse.json({ error: err.message }, { status: err.status, headers });
    console.error('Replay storage unavailable', err instanceof Error ? err.name : 'unknown');
    return NextResponse.json({ error: '暂时无法读取挑战，请稍后重试。' }, { status: 503, headers });
  }
}
