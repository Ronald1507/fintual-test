# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Context

Job-application take-home: a `Portfolio` class with a `rebalance()` method that says which stocks to sell/buy to match a target allocation. Evaluators require that any LLM conversation used be shared (exported to `llm-conversation.md`, referenced from `README.md`).

## Commands

Node.js >= 22.6, no dependencies, no build step: TypeScript runs natively via `--experimental-strip-types`.

- All tests: `npm test`
- Single test: `node --experimental-strip-types --no-warnings --test --test-name-pattern="balanced" "src/**/*.test.ts"`

Type-stripping constraints: imports must use the `.ts` extension, and TS-only runtime syntax (enums, namespaces, constructor parameter properties) is not supported.

## Architecture

All logic is in `src/portfolio.ts`:

- `Stock` keeps its last price; `currentPrice()` reads it, `updatePrice()` sets it (validated > 0).
- `Portfolio` keeps two maps keyed by symbol: `holdings` (stock + shares) and `allocation` (stock + weight). `setAllocation` validates at the boundary (weights >= 0, no duplicates, sum to 1 within 1e-9) so `rebalance()` can trust it.
- `rebalance()` iterates the union of held and allocated symbols: `diff = totalValue * weight - currentValue`; positive = BUY, negative = SELL, `shares = |diff| / price`. Unallocated holdings get weight 0 (sold entirely). Diffs under $0.01 are skipped. Sells are sorted first. It returns orders only and never mutates the portfolio.

Documented assumptions (see README): fractional shares allowed, no fees/taxes, self-financed rebalance, money as `number` rather than decimal/cents.
