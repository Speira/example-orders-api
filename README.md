# orders-api

Training project 1: an orders and payments API that stays correct under concurrency and failure.

**Current step:** [1a. Orders and payments](documentation/briefs/1a-orders-and-payments.md)

## Run

```bash
pnpm install
pnpm db:up              # Postgres 18 on localhost:5434
pnpm test:integration   # the exercise: fails until you implement it
pnpm check              # format, lint, types, dead code, unit tests
pnpm dev                # http://127.0.0.1:3100/health
```

Run one step at a time with `pnpm test:integration step1`.

## Packages

- `context-orders`: domain, use cases and database access. Provided: the `PaymentGateway` port, a simulated gateway, the migration runner and the `product` table.
- `api-orders`: the Express app (`createApp`) and the integration tests.
