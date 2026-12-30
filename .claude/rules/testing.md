---
description: Testing conventions
paths:
  - 'packages/*/test/**'
  - '**/*.test.{ts,tsx}'
---

# Tests

- Vitest. A `test/` folder mirrors `src/`: `src/domain/Chart.ts` → `test/domain/Chart.test.ts`.
  Import the code under test with the package alias (`#context-chart/domain/Chart`), never with
  `../../src`.
- Name integration tests `*.integration.test.ts`. They run only through `pnpm test:integration`,
  because they need local infrastructure.
- Use one `describe` per unit, nest a `describe` per method, and name cases `it('should …')`.
  Files run in parallel, tests within a file in order. `describe.concurrent` is opt-in, for
  I/O-bound suites with no shared state.
- Test behaviour: validation rules, business logic, error propagation, edge cases. Don't test
  logging, internal calls or private helpers.
- Mock ports rather than modules. With Effect, provide a test `Layer` (`Layer.succeed(Port, mock)`)
  and assert on the `Effect.runPromise` / `Effect.either` result.
- Aim for 100% coverage on `shared-*` utils. Cover domain rules exhaustively. Keep UI tests for
  critical flows.
