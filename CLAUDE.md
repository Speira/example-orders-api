# CLAUDE.md

orders-api: a training project where the user learns backend engineering by building an orders and
payments API that stays correct under concurrency and failure.

## Non-negotiable constraints

- **The user writes the core code.** Do not implement a brief (`documentation/briefs/`) or paste its
  solution unless they explicitly ask. Give hints, ask questions, explain concepts and review.
- Exercise tests (`packages/api-orders/test/step*.integration.test.ts`) fail until the step is done.
  Never weaken them to make them pass.
- PostgreSQL through `pg`, without an ORM. Ask before adding infrastructure.
- README.md files are the source of truth: read the relevant package README (and `documentation/`) before
  starting a task, and update them (plus this file when relevant) after every impactful change:
  commands, directories, decisions, remaining TODOs. Keep them short, as they save tokens next time.
- Do not guess on architectural forks (screen scope, API access pattern, state-management
  library, design tokens, new dependency). Ask first. Purely mechanical choices don't need a question.
- Do not start dev servers on your own initiative. Verify with `pnpm check` (format, lint,
  typecheck, knip, tests); for UI changes, say the change is unverified in a running app.
- pnpm only, from the repo root: `pnpm --filter <package> <script>`. Never `npm`/`yarn`.

## Commands

```bash
pnpm install              # once, from the root
pnpm check                # quality gate: format:check → lint → typecheck → knip → test:run
pnpm lint | lint:fix      # ESLint 10 (type-aware)
pnpm format               # prettier --write + eslint --fix
pnpm typecheck            # tsc --noEmit in every package
pnpm knip                 # unused files, exports and dependencies
pnpm test                 # vitest (watch) — test:run once — coverage (integration excluded)
pnpm db:up | db:down      # local Postgres on :5434
pnpm test:integration     # *.integration.test.ts (needs `pnpm db:up`)
pnpm codegen              # generated code (GraphQL, barrels…)
pnpm dev                  # api-* and client-* dev servers
pnpm clean
pnpm changeset            # version a package change
```

## Architecture: modular monolith (DDD)

pnpm workspace; every package lives in `packages/` and is named `@orders/<role>-<name>`:

| Role           | Contains                                 | May import                   |
| -------------- | ---------------------------------------- | ---------------------------- |
| `shared-*`     | kernel: value objects, utils, contracts  | `shared-*`                   |
| `context-*`    | one DDD bounded context                  | `shared-*`                   |
| `api-*`        | back-end entry points (Lambda, Express…) | `context-*`, `shared-*`      |
| `client-*`     | front-ends (Next.js, Vite + React)       | `shared-*`                   |
| `deployment-*` | infrastructure as code (AWS CDK)         | everything except `client-*` |

Documentation: `documentation/HLD.md`, `documentation/LLD/`, `documentation/ADRs/`, `documentation/workflows/`.

Inside a `context-*` package (layers point inward, enforced by ESLint):

- `domain/`: entities, aggregates, value objects, events, errors, repository **ports**
  (interface + tag). No I/O or framework imports.
- `application/`: `commands/<Name>/` and `queries/<Name>/` (a `XCommand` + `XHandler` pair). Depends
  on domain ports only.
- `infrastructure/`: port implementations (DynamoDB, SQLite…). Never imports `interface/`.
- `interface/`: GraphQL resolvers / HTTP routes / schema, mapping I/O to commands and queries.

Packages are **source-first**: `exports` point at `./src/*.ts`, with no build step. Bundlers
(Next, Vite, esbuild/CDK) and Vitest consume the TypeScript directly. Cross-package imports go
through the `exports` map only, never `@scope/pkg/src/...`.

Errors are typed `{ error: 'UPPER_SNAKE_CODE' }` payloads / discriminated unions
(`{ valid: true; data } | { valid: false; error }`). The back-end is plain TypeScript, without Effect.

## Code conventions (enforced by ESLint + Prettier, see .claude/rules/)

- Prettier: 2 spaces, 100 columns, semicolons, single quotes, trailing commas.
- Imports: `effect`/`react` → external → `@orders/*` → `#<package>/` → relative `./` → styles.
  Each package has its own alias named after it (`#context-orders/*` → its `src/`), declared in its
  `package.json` `imports` and in the root `tsconfig.base.json` `paths`. Use it to cross
  directories; relative imports only for siblings. Another package is always reached by its
  package name (`@orders/<role>-<name>`, a `workspace:*` dependency), never by a path. Type imports are inline (`import { type A, B }`), or `import type` when all are types.
- Named exports only (default exports only where a framework requires them).
- The file's exported functions, components and hooks are `function` declarations. Arrows are for
  callbacks, local helpers, one-line expression helpers
  (`export const checkIsSharp = (n: Note) => n.includes(SHARP)`) and typed handlers.
- `interface` for object shapes (no `I` prefix), `type` for unions/mapped types. No `enum`:
  `as const` objects. No `any`; use `unknown`.
- Naming: PascalCase files for components/classes, camelCase for hooks/utils; UPPER_SNAKE constants;
  booleans prefixed `is/has/can/should/could/require`; boolean-returning functions prefixed
  `check` (`checkIsEligible`); arrays plural or suffixed `List`; names of 4 words max.
- Helpers are static-only classes (`StringUtils.checkIsEmail`, `PatientCreateHelper.createPatient`).
- `console` is forbidden except `console.warn`/`console.error`; use the logger.
- Functions over 200 lines are a warning: split them. More than 5 `if/else if` branches: use `switch`.

## Testing

- Vitest. Tests live in a `test/` folder mirroring `src/` (`src/domain/Order.ts` →
  `test/domain/Order.test.ts`) and import the code through `#<package>/…`.
- `describe` per unit / method, `it('should …')`. Files run in parallel; tests inside a file run
  in order (opt into `describe.concurrent` only for I/O-bound suites without shared state).
- Test behaviour (validation, business rules, error propagation), not implementation details
  (logging, internal calls).

## Git

- Hooks (lefthook, installed by `pnpm install`):
  - pre-commit: Prettier + `eslint --fix` on staged files, re-staged automatically.
  - commit-msg: Conventional Commits check.
  - pre-push: `typecheck` + `test:run`.
  - Never bypass them with `--no-verify`; fix the cause instead.
- CI (`.github/workflows/`) runs the same checks on every PR, and checks that the PR title is a
  Conventional Commit (PRs are squash-merged).
- Conventional Commits: `type(scope): summary` with `feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert`.
- Specs and plans: `documentation/superpowers/specs/YYYY-MM-DD-<slug>-design.md` and `…/plans/YYYY-MM-DD-<slug>.md`.
