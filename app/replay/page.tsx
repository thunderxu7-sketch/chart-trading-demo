import { ReplayDesk } from '@/components/replay/replay-desk';
import { metadata as seo } from '@/lib/server/seo';
import './replay.css';

export const metadata = seo('每日行情复盘挑战', '用虚拟资金回放 BTC 历史行情，完成后与好友比较每一步决策。', '/replay');
export default function ReplayPage() {
  return <div className="page replay"><header><h1>每日行情复盘挑战</h1>
    <p>带着 10,000 模拟 USDT，做 12 次决策。收盘后，看看自己和全程持有差了多少。</p></header>
    <ReplayDesk />
    <p className="replay-source">本页按匿名浏览器统计开局、完赛、好友链接进入和次日继续操作的人数。</p>
    <p className="replay-source">每期于北京时间零点更新。历史行情改编自 <a href="https://github.com/binance/binance-public-data">Binance Vision</a>，
      图表与行情数据采用 <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>。</p>
  </div>;
}
