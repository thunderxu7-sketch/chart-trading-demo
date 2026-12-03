'use client';
import { useEffect, useRef } from 'react';
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, type UTCTimestamp } from 'lightweight-charts';
import { CONTEXT, type Game } from '@/lib/replay/model';

const timestamp = (i: number) => ((i + 1) * 900) as UTCTimestamp;
const relativeTime = (t: unknown) => `第 ${Math.round(Number(t) / 900)} 根`;
export default function ReplayChart({ game, onReady }: { game: Game; onReady: () => void }) {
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
    const scale = chart.timeScale();
    let ready = false;
    let frame = 0;
    let latestClose: number | undefined;
    function fitAndCheck() {
      if (latestClose === undefined || scale.width() <= 0) return;
      scale.fitContent();
      if (ready) return;
      cancelAnimationFrame(frame);
      // fitContent queues a draw. Check the resulting scales on the following frame.
      frame = requestAnimationFrame(() => {
        if (latestClose !== undefined && scale.getVisibleLogicalRange() && series.priceToCoordinate(latestClose) !== null) {
          ready = true;
          onReady();
        }
      });
    }
    scale.subscribeSizeChange(fitAndCheck);
    render.current = ({ bars, actions }) => {
      series.setData(bars.map(([open, high, low, close], i) => ({
        time: timestamp(i), open: open / 100, high: high / 100, low: low / 100, close: close / 100
      })));
      markers.setMarkers(actions.flatMap((action, i) => action === 'hold' ? [] : [{
        time: timestamp(CONTEXT - 1 + i), position: action === 'buy' ? 'belowBar' : 'aboveBar',
        shape: action === 'buy' ? 'arrowUp' : 'arrowDown', color: action === 'buy' ? '#82deb1' : '#eb8791',
        text: action === 'buy' ? '买' : '卖'
      }]));
      latestClose = bars.at(-1)![3] / 100;
      fitAndCheck();
    };
    return () => {
      cancelAnimationFrame(frame);
      scale.unsubscribeSizeChange(fitAndCheck);
      render.current = null;
      chart.remove();
    };
  }, [onReady]);
  useEffect(() => { render.current?.(game); }, [game]);
  return <div className="replay-chart" role="img" aria-label="BTC 历史 K 线及本局买卖点" ref={ref} />;
}
