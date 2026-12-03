import Link from 'next/link';
import { getMarket } from '@/lib/server/market';
import { metadata as seo } from '@/lib/server/seo';
import { MarketSummary } from '@/components/market-summary';
export const metadata = seo('每日行情复盘与链上交易', '匿名参加 BTC 历史行情复盘，与好友比较决策，或进入本地 DEX 交易演示。', '/');
export const revalidate = 60;
export default async function Home() {
  const market = (await getMarket('eth-musd'))!;
  return <div className="page home"><section className="hero"><h1>如果回到当时，<br /><em>你会怎么买卖？</em></h1><p>在一段真实的 BTC 历史行情里做 12 次模拟决策，<br />然后和朋友比一比同一段行情。</p><div className="hero-actions"><Link className="primary link-button" prefetch={false} href="/replay">开始今日复盘 <span aria-hidden="true">↗</span></Link><Link className="secondary link-button" prefetch={false} href="/trade/eth-musd">进入交易面板</Link></div></section>
    <MarketSummary market={market} /><section className="feature-grid"><article><span>01 / CHART</span><h2>看清市场</h2><p>TradingView Lightweight Charts K 线与合成订单簿，实时模式和静态摘要自由切换。</p></article><article><span>02 / CONTROL</span><h2>掌控每一步</h2><p>精确金额、滑点上限、明确授权。每笔测试交易都有可跟踪的状态。</p></article><article><span>03 / RESILIENCE</span><h2>弱网也从容</h2><p>网络受限时自动暂停行情流，保留可读的历史摘要和基本操作。</p></article></section></div>;
}
