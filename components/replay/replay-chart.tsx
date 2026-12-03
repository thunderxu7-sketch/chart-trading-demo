'use client';
import { useEffect, useRef } from 'react';
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, type UTCTimestamp } from 'lightweight-charts';
import { CONTEXT, type Game } from '@/lib/replay/model';

const timestamp = (i: number) => ((i + 1) * 900) as UTCTimestamp;
const relativeTime = (t: unknown) => `第 ${Math.round(Number(t) / 900)} 根`;
export default function ReplayChart({ game }: { game: Game }) {
  const ref = useRef<HTMLDivElement>(null);
  const render = useRef<((game: Game) => void) | null>(null);
  useEffect(() => {
    const chart = createChart(ref.current!, {
      autoSize: true, layout: { background: { type: ColorType.Solid, color: '#101519' }, textColor: '#9aaeb4' },
      grid: { vertLines: { color: '#1d282c' }, horzLines: { color: '#1d282c' } },
      localization: { timeFormatter: relativeTime }, timeScale: { tickMarkFormatter: relativeTime },
      handleScroll: false, handleScale: false
    });
    const series = chart.addSeries(CandlestickSeries, { upColor: '#82deb1', downColor: '#eb8791',
      wickUpColor: '#82deb1', wickDownColor: '#eb8791', borderVisible: false });
    const markers = createSeriesMarkers(series);
    render.current = ({ bars, actions }) => {
      series.setData(bars.map(([open, high, low, close], i) => ({
        time: timestamp(i), open: open / 100, high: high / 100, low: low / 100, close: close / 100
      })));
      markers.setMarkers(actions.flatMap((action, i) => action === 'hold' ? [] : [{
        time: timestamp(CONTEXT - 1 + i), position: action === 'buy' ? 'belowBar' : 'aboveBar',
        shape: action === 'buy' ? 'arrowUp' : 'arrowDown', color: action === 'buy' ? '#82deb1' : '#eb8791',
        text: action === 'buy' ? '买' : '卖'
      }]));
      chart.timeScale().fitContent();
    };
    return () => { render.current = null; chart.remove(); };
  }, []);
  useEffect(() => { render.current?.(game); }, [game]);
  return <div className="replay-chart" role="img" aria-label="BTC 历史 K 线及本局买卖点" ref={ref} />;
}
