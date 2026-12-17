# Portfolio Rebalance

A `Portfolio` holds `Stock`s and a target allocation (e.g. 40% META, 60% AAPL).
`rebalance()` returns which stocks to sell and which to buy to match that allocation.

## Run

Requires Node.js >= 22.6 (runs TypeScript natively, no dependencies).

```bash
npm test
```

## Usage

```ts
const meta = new Stock('META', 100);
const aapl = new Stock('AAPL', 50);

const portfolio = new Portfolio();
portfolio.addStock(meta, 8); // $800
portfolio.addStock(aapl, 4); // $200
portfolio.setAllocation([
  { stock: meta, weight: 0.4 },
  { stock: aapl, weight: 0.6 },
]);

portfolio.rebalance();
// [ { symbol: 'META', action: 'SELL', shares: 4, amount: 400 },
//   { symbol: 'AAPL', action: 'BUY',  shares: 8, amount: 400 } ]
```

## How it works

For each stock, `target = totalValue * weight` and `diff = target - currentValue`.
A positive diff means BUY, a negative one means SELL; `shares = |diff| / currentPrice`.

- Stocks held but not allocated have weight 0, so they are sold entirely.
- Allocated stocks not held yet are bought from zero.
- Sells are listed first, since their proceeds fund the buys.
- `rebalance()` only reports orders; it does not change the portfolio.
- One symbol maps to one `Stock` object, so every calculation reads the same price.
  Passing a different object for a symbol already in use throws.

## Assumptions and trade-offs

- **Fractional shares** are allowed, so the result is exact. With whole shares only,
  quantities must be rounded and a small cash remainder appears.
- **No fees or taxes**: rebalancing is self-financed, so total value does not change.
  Real fees or taxes on gains might make it cheaper to tolerate small deviations.
- **Minimum order of $0.01**: smaller differences are float noise, not real orders.
  A production version would use a larger threshold (a drift band) to avoid tiny trades.
- **Prices**: `currentPrice()` returns the last price stored with `updatePrice()`;
  in a real app it would come from a market data service.
- Money uses `number` for simplicity; production code should use integer cents or a decimal type.

## LLM usage

This solution was built with Claude Code (Claude Opus). The full conversation is in
[`llm-conversation.md`](./llm-conversation.md).
