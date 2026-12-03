import assert from 'node:assert/strict';
import test from 'node:test';
import { simulate, START_CENTS, type Action, type Bar } from '../../lib/replay/model';
const bars: Bar[] = Array.from({ length: 24 }, (_, i) => {
  const p = 6_000_103 + i * 10_007;
  return [p,p,p,p];
});
test('hold benchmark uses the first decision close and identical integer rounding', () => {
  const actions: Action[] = Array(12).fill('hold');
  assert.equal(simulate(bars, actions).wealth, START_CENTS);
  actions[0] = 'buy';
  const bought = simulate(bars, actions);
  assert.ok(bought.wealth > START_CENTS);
  assert.equal(bought.benchmark, bought.wealth);
  const flat: Bar[] = bars.map(() => bars[0]);
  const roundTrip = simulate(flat, ['buy','sell']);
  assert.ok(roundTrip.cash <= START_CENTS && roundTrip.cash >= START_CENTS - 1);
  assert.equal(roundTrip.sats, 0);
});
