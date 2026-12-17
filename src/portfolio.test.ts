import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Portfolio, Stock } from './portfolio.ts';

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('sells the overweight stock and buys the underweight one', () => {
  const meta = new Stock('META', 100);
  const aapl = new Stock('AAPL', 50);
  const p = new Portfolio();
  p.addStock(meta, 8); // 800
  p.addStock(aapl, 4); // 200 -> total 1000
  p.setAllocation([
    { stock: meta, weight: 0.4 }, // target 400
    { stock: aapl, weight: 0.6 }, // target 600
  ]);

  const orders = p.rebalance();

  assert.equal(orders.length, 2);
  assert.equal(orders[0].symbol, 'META');
  assert.equal(orders[0].action, 'SELL');
  close(orders[0].shares, 4);
  close(orders[0].amount, 400);
  assert.equal(orders[1].symbol, 'AAPL');
  assert.equal(orders[1].action, 'BUY');
  close(orders[1].shares, 8);
  close(orders[1].amount, 400);
});

test('sells everything not in the allocation and buys allocated stocks not held', () => {
  const tsla = new Stock('TSLA', 200);
  const aapl = new Stock('AAPL', 50);
  const p = new Portfolio();
  p.addStock(tsla, 5); // 1000
  p.setAllocation([{ stock: aapl, weight: 1 }]);

  const orders = p.rebalance();

  assert.deepEqual(
    orders.map((o) => [o.symbol, o.action]),
    [['TSLA', 'SELL'], ['AAPL', 'BUY']],
  );
  close(orders[0].shares, 5);
  close(orders[1].shares, 20);
});

test('a balanced portfolio needs no orders', () => {
  const meta = new Stock('META', 100);
  const aapl = new Stock('AAPL', 50);
  const p = new Portfolio();
  p.addStock(meta, 4);
  p.addStock(aapl, 12);
  p.setAllocation([
    { stock: meta, weight: 0.4 },
    { stock: aapl, weight: 0.6 },
  ]);
  assert.deepEqual(p.rebalance(), []);
});

test('uses the latest price: a price change unbalances the portfolio', () => {
  const meta = new Stock('META', 100);
  const aapl = new Stock('AAPL', 50);
  const p = new Portfolio();
  p.addStock(meta, 4);
  p.addStock(aapl, 12);
  p.setAllocation([
    { stock: meta, weight: 0.4 },
    { stock: aapl, weight: 0.6 },
  ]);

  meta.updatePrice(200); // META 800, AAPL 600 -> total 1400, META target 560

  const [sell, buy] = p.rebalance();
  assert.equal(sell.symbol, 'META');
  close(sell.amount, 240);
  assert.equal(buy.symbol, 'AAPL');
  close(buy.amount, 240);
});

test('applying the orders leaves the portfolio balanced', () => {
  const stocks = [new Stock('META', 312.5), new Stock('AAPL', 187.3), new Stock('TSLA', 241.1)];
  const p = new Portfolio();
  p.addStock(stocks[0], 7);
  p.addStock(stocks[2], 13);
  p.setAllocation([
    { stock: stocks[0], weight: 0.25 },
    { stock: stocks[1], weight: 0.75 },
  ]);
  const totalBefore = p.totalValue();

  const after = new Portfolio();
  for (const s of stocks) {
    const order = p.rebalance().find((o) => o.symbol === s.symbol);
    const shares = p.getShares(s.symbol) + (order ? (order.action === 'BUY' ? 1 : -1) * order.shares : 0);
    if (shares > 1e-9) after.addStock(s, shares);
  }
  after.setAllocation([
    { stock: stocks[0], weight: 0.25 },
    { stock: stocks[1], weight: 0.75 },
  ]);

  close(after.totalValue(), totalBefore); // self-financed: sells pay for buys
  assert.deepEqual(after.rebalance(), []);
});

test('rejects a different Stock instance for an already used symbol', () => {
  const p = new Portfolio();
  p.addStock(new Stock('META', 100), 1);
  assert.throws(() => p.setAllocation([{ stock: new Stock('META', 200), weight: 1 }]), /META/);
  assert.throws(() => p.addStock(new Stock('META', 200), 1), /META/);
});

test('rejects invalid input', () => {
  const meta = new Stock('META', 100);
  const p = new Portfolio();
  assert.throws(() => new Stock('X', 0));
  assert.throws(() => p.addStock(meta, -1));
  assert.throws(() => p.setAllocation([{ stock: meta, weight: 0.5 }]), /add up to 1/);
  assert.throws(() => p.setAllocation([{ stock: meta, weight: 0.5 }, { stock: meta, weight: 0.5 }]));
  assert.throws(() => p.rebalance(), /no allocation/);
});
