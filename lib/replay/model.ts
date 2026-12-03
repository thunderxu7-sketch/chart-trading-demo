export const ROUNDS = 12;
export const CONTEXT = 12;
export const START_CENTS = 1_000_000;
export type Action = 'buy' | 'sell' | 'hold';
export const actionLabels: Record<Action, string> = { buy: '买入', sell: '卖出', hold: '观望' };
export type Bar = [number, number, number, number]; // OHLC, in USDT cents
export type Result = { day: string; from: string; to: string; wealth: number; benchmark: number; share: string };
export type Game = {
  day: string; bars: Bar[]; actions: Action[]; cash: number; sats: number;
  history: { day: string; steps: number }[];
  result: Result | null; opponent: { actions: Action[]; wealth: number } | null;
};

// A purchase spends up to all available cents. Round its cost up, and round sale proceeds down.
const SATS = 100_000_000n;
function buy(cash: bigint, price: bigint) {
  const units = cash * SATS / price;
  return { units, cost: (units * price + SATS - 1n) / SATS };
}
export function simulate(bars: Bar[], actions: Action[]) {
  let cash = BigInt(START_CENTS), sats = 0n;
  for (const [step, action] of actions.entries()) {
    const price = BigInt(bars[CONTEXT - 1 + step][3]);
    if (action === 'buy') {
      if (sats > 0n) throw new Error('Already holding BTC');
      const { units, cost } = buy(cash, price);
      cash -= cost;
      sats += units;
    } else if (action === 'sell') {
      if (sats === 0n) throw new Error('No BTC to sell');
      cash += sats * price / SATS;
      sats = 0n;
    }
  }
  const mark = BigInt(bars[CONTEXT - 1 + actions.length][3]);
  const initial = BigInt(START_CENTS);
  const baseline = buy(initial, BigInt(bars[CONTEXT - 1][3]));
  return { cash: Number(cash), sats: Number(sats), wealth: Number(cash + sats * mark / SATS),
    benchmark: Number(initial - baseline.cost + baseline.units * mark / SATS) };
}
