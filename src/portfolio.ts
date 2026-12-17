/**
 * Portfolio rebalancing module.
 *
 * Thinking process:
 * 1. A portfolio's value is the sum of (shares * current price) of every holding.
 * 2. The allocation says what fraction of that value each stock SHOULD represent
 *    (e.g. META 0.4, AAPL 0.6).
 * 3. For each stock: targetValue = totalValue * weight, and the difference with its
 *    current value tells us how much money to move. Dividing by the price gives shares.
 *    Positive -> BUY, negative -> SELL.
 * 4. A stock we hold but that is not in the allocation has weight 0, so it is sold
 *    entirely. A stock in the allocation that we do not hold yet is bought from zero.
 *
 * Assumptions (stated explicitly because the statement leaves them open):
 * - Fractional shares are allowed (as in Fintual and most modern brokers), so the
 *   rebalance can be exact. With whole shares only, quantities would need rounding
 *   and a small cash remainder would be left over.
 * - No fees, taxes or cash injections: rebalancing is self-financed, the money from
 *   sales pays for the purchases, so total value stays the same.
 * - Allocation weights are fractions that must add up to 1.
 */

export class Stock {
  readonly symbol: string;
  private price: number;

  constructor(symbol: string, price: number) {
    this.symbol = symbol;
    this.price = 0;
    this.updatePrice(price);
  }

  /** Returns the last available price of the stock. */
  currentPrice(): number {
    return this.price;
  }

  /** Stores a new last-available price (e.g. fed by a market data source). */
  updatePrice(price: number): void {
    if (!(price > 0)) throw new Error(`Invalid price for ${this.symbol}: ${price}`);
    this.price = price;
  }
}

export type Action = 'BUY' | 'SELL';

export interface RebalanceOrder {
  symbol: string;
  action: Action;
  shares: number; // always positive; the direction is given by `action`
  amount: number; // money involved: shares * current price
}

// Differences smaller than this (in money) are noise, not worth an order.
const MIN_ORDER_AMOUNT = 0.01;
// Tolerance for the allocation weights to add up to 1 (floating point).
const WEIGHT_TOLERANCE = 1e-9;

export class Portfolio {
  // Keyed by symbol so each stock appears once in each collection.
  private readonly holdings = new Map<string, { stock: Stock; shares: number }>();
  private readonly allocation = new Map<string, { stock: Stock; weight: number }>();

  /** Adds shares of a stock to the portfolio (accumulates if already held). */
  addStock(stock: Stock, shares: number): void {
    if (!(shares > 0)) throw new Error(`Invalid shares for ${stock.symbol}: ${shares}`);
    this.assertSameStock(stock);
    const current = this.holdings.get(stock.symbol)?.shares ?? 0;
    this.holdings.set(stock.symbol, { stock, shares: current + shares });
  }

  /**
   * Sets the target distribution, replacing the previous one.
   * Validated here, at the boundary, so rebalance() can trust it.
   */
  setAllocation(targets: { stock: Stock; weight: number }[]): void {
    const symbols = new Set(targets.map((t) => t.stock.symbol));
    if (symbols.size !== targets.length) throw new Error('Duplicated stock in allocation');
    if (targets.some((t) => !(t.weight >= 0))) throw new Error('Weights must be >= 0');
    for (const t of targets) this.assertSameStock(t.stock);
    const sum = targets.reduce((acc, t) => acc + t.weight, 0);
    if (Math.abs(sum - 1) > WEIGHT_TOLERANCE) {
      throw new Error(`Allocation weights must add up to 1, got ${sum}`);
    }

    this.allocation.clear();
    for (const t of targets) this.allocation.set(t.stock.symbol, t);
  }

  /**
   * One symbol must map to one Stock object, so every calculation reads the same price.
   * Two objects for META with different prices would make totalValue() and rebalance()
   * disagree and produce wrong orders.
   */
  private assertSameStock(stock: Stock): void {
    const known = this.holdings.get(stock.symbol)?.stock ?? this.allocation.get(stock.symbol)?.stock;
    if (known && known !== stock) {
      throw new Error(`A different Stock object is already used for ${stock.symbol}`);
    }
  }

  getShares(symbol: string): number {
    return this.holdings.get(symbol)?.shares ?? 0;
  }

  /** Current market value of the whole portfolio. */
  totalValue(): number {
    let total = 0;
    for (const { stock, shares } of this.holdings.values()) total += shares * stock.currentPrice();
    return total;
  }

  /**
   * Returns the orders needed to match the allocation, sells first.
   * Sells go first because, in practice, their proceeds fund the buys.
   * It does not modify the portfolio: it only says what to do.
   */
  rebalance(): RebalanceOrder[] {
    if (this.allocation.size === 0) throw new Error('Portfolio has no allocation');

    const total = this.totalValue();
    const orders: RebalanceOrder[] = [];

    // Union of held and allocated stocks: both can need an order.
    const symbols = new Set([...this.holdings.keys(), ...this.allocation.keys()]);

    for (const symbol of symbols) {
      const stock = (this.allocation.get(symbol) ?? this.holdings.get(symbol))!.stock;
      const price = stock.currentPrice();
      const weight = this.allocation.get(symbol)?.weight ?? 0;

      const currentValue = this.getShares(symbol) * price;
      const diff = total * weight - currentValue;
      if (Math.abs(diff) < MIN_ORDER_AMOUNT) continue;

      orders.push({
        symbol,
        action: diff > 0 ? 'BUY' : 'SELL',
        shares: Math.abs(diff) / price,
        amount: Math.abs(diff),
      });
    }

    return orders.sort((a, b) => (a.action === b.action ? 0 : a.action === 'SELL' ? -1 : 1));
  }
}
