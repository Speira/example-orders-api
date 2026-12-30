---
description: DDD rules for bounded contexts and API packages
paths:
  - 'packages/context-*/**'
  - 'packages/api-*/**'
---

# Bounded contexts (`context-*`) and APIs (`api-*`)

- Layout: `src/{domain,application,infrastructure,interface}` + `test/` mirroring `src/`.
  Inside the package, import through its own alias (`#context-chart/domain`).
  Each folder has an `index.ts` barrel (`export * from './X'`), and the package root re-exports
  what other packages may use.
- **domain/**: `<Entity>.ts` (immutable class with static `create`/`parse`/`update`/`toRecord`),
  `<Entity>Aggregate.ts`, `valueObjects/`, `events/`, `errors/<Entity>Error.ts` (one union type +
  one class per error), `<Entity>Repository.ts` / `<Entity>Projection.ts` ports (interface +
  tag with the same name). No I/O, no framework, no logging.
- **application/**: `commands/<Verb><Entity>/{<Verb><Entity>Command.ts,<Verb><Entity>Handler.ts}`
  and the same for `queries/`. A handler is a static `execute(command)` that orchestrates domain +
  ports and never touches infrastructure directly.
- **infrastructure/**: `<Tech><Entity>Repository.ts` implementing a port, plus the live layers /
  factories (`services.ts`). Configuration comes from env with safe defaults.
- **interface/**: resolvers/routes validate input at the edge (schema decode), call a
  command or query, and map domain errors to transport errors (`{ error: 'UPPER_SNAKE_CODE' }`).
- Persistence: an append-only event store + a denormalized projection when history matters;
  a single table per access pattern (DynamoDB) or plain SQL tables (SQLite/Postgres) otherwise.
- Multi-tenancy: every query is scoped by the tenant id taken from the auth claims, never from
  the payload.
- Cross-context communication goes through events/contracts in `shared-*`, never direct imports.
