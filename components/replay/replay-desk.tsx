'use client';
import ReplayChart from './replay-chart';
import { useCallback, useEffect, useRef, useState } from 'react';
import { actionLabels, CONTEXT, ROUNDS, START_CENTS, type Action, type Game } from '@/lib/replay/model';
const money = (cents: number) => (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const delta = (cents: number) => (cents > 0 ? '+' : '') + money(cents);
const dateTime = (iso: string) => iso.slice(0, 16).replace('T', ' ');

export function ReplayDesk() {
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState('');
  const [chartReady, setChartReady] = useState(false);
  const onChartReady = useCallback(() => setChartReady(true), []);
  const [busy, setBusy] = useState(false);
  const [shareStatus, setShareStatus] = useState('');
  const lock = useRef(false);
  const shareField = useRef<HTMLInputElement>(null);
  const request = useCallback(async (action?: Action, current?: Game) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError('');
    const url = new URL(window.location.href);
    try {
      const response = await fetch('/api/replay', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: action ? 'move' : 'open', vs: url.searchParams.get('vs') ?? undefined,
          day: current?.day ?? url.searchParams.get('day') ?? undefined, step: current?.actions.length, action }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '无法读取挑战。');
      setGame(payload);
      if (!url.searchParams.has('vs')) {
        url.searchParams.set('day', payload.day);
        window.history.replaceState(null, '', url);
      }
    } catch (e) { setError(e instanceof Error ? e.message : '请求中断。'); }
    finally { lock.current = false; setBusy(false); }
  }, []);
  useEffect(() => { void request(); }, [request]);
  const failure = error && <div role="alert" className="replay-error">{error} <button onClick={() => void request()} disabled={busy}>重新读取</button> <a href="/replay">返回今日挑战</a></div>;
  if (!game) return <section className="replay-loading">{failure || <span role="status">正在加载本局 K 线…</span>}</section>;
  const { result, opponent, actions, bars } = game;
  const shareUrl = result ? new URL('/replay?vs=' + result.share, window.location.origin).href : '';
  async function copyShare() {
    try { await navigator.clipboard.writeText(shareUrl); setShareStatus('链接已复制'); }
    catch { shareField.current?.focus(); shareField.current?.select(); setShareStatus('请复制已选中的链接'); }
  }
  return <section aria-label="复盘操作区">
    <div className="replay-top"><span>BTC / USDT · 15 分钟</span><span>{game.day} 期</span></div>
    <div className="replay-columns">
      <div className="panel"><div className="replay-price"><span>最近收盘</span><strong>{money(bars.at(-1)![3])}</strong><small>USDT</small></div>
        <div className="replay-chart-frame">
          <ReplayChart game={game} onReady={onChartReady} />
          {!chartReady && <div className="replay-chart-loading" role="status">正在绘制 K 线…</div>}
        </div></div>
      <aside className="panel replay-controls" aria-busy={busy}>
        <h2>{result ? '本局结果' : '你的决策'}</h2>
        {result ? <>
          <p>模拟盈亏 <b>{delta(result.wealth - START_CENTS)} USDT</b></p>
          <p>全程持有盈亏 <b>{delta(result.benchmark - START_CENTS)} USDT</b></p>
          <p>相对持有 <b>{delta(result.wealth - result.benchmark)} USDT</b></p>
          {opponent && <p>好友模拟盈亏 <b>{delta(opponent.wealth - START_CENTS)} USDT</b></p>}
        </> : <>
          <p aria-live="polite">已完成 <b>{actions.length} / {ROUNDS} 步</b></p>
          <p>可用模拟资金 <b>{money(game.cash)} USDT</b></p><p>持仓 <b>{(game.sats / 1e8).toFixed(8)} BTC</b></p>
          <div className="replay-buttons">{(['buy','sell','hold'] as const).map(a =>
            <button key={a} disabled={busy || !chartReady || (a === 'buy' && game.sats > 0) || (a === 'sell' && !game.sats)}
              onClick={() => void request(a, game)}>{actionLabels[a]}</button>)}</div>
          <small>买卖均按当前收盘价全仓模拟成交，手续费为零。每次决策后揭晓下一根 K 线。</small>
        </>}{failure}
      </aside>
    </div>
    {result && <section className="replay-results"><h2>这段行情发生在什么时候？</h2>
      <p>{dateTime(result.from)} 至 {dateTime(result.to)} UTC · BTC / USDT</p>
      <label htmlFor="replay-share">邀请好友挑战同一段行情</label>
      <div className="replay-share"><input id="replay-share" ref={shareField} readOnly value={shareUrl} /><button onClick={copyShare}>复制链接</button></div>
      <span role="status">{shareStatus}</span>
      <h2>{opponent ? '逐步对比' : '我的决策记录'}</h2>
      <table><thead><tr><th>步数</th><th>决策价格（USDT）</th><th>我</th>{opponent && <th>好友</th>}</tr></thead>
      <tbody>{actions.map((a, i) => <tr key={i}><td>{i + 1}</td><td>{money(bars[CONTEXT - 1 + i][3])}</td><td>{actionLabels[a]}</td>
        {opponent && <td>{actionLabels[opponent.actions[i]]}</td>}</tr>)}</tbody></table>
      <a href="/replay">打开今日挑战</a></section>}
    {game.history.length > 0 && <section className="replay-history"><h2>我的其他挑战</h2><ul>
      {game.history.map(entry => <li key={entry.day}><a href={'/replay?day=' + entry.day}>{entry.day} · {entry.steps === ROUNDS ? '查看结果' : `继续第 ${entry.steps + 1} 步`}</a></li>)}
    </ul></section>}
  </section>;
}
