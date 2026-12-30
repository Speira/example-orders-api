---
description: TypeScript style rules for every package
paths:
  - 'packages/**/*.{ts,tsx}'
---

# TypeScript

- Trust inference for locals; annotate exported function signatures and public class members.
- Derive types instead of re-writing them: `z.infer`, `typeof Schema.Type`, `Chart['id']`,
  `(typeof STATUS)[keyof typeof STATUS]`.
- `interface` for object shapes (props, ports, records), `type` for unions, mapped and utility types.
  Never prefix interfaces with `I`.
- No `enum`, `namespace` or constructor parameter properties (`erasableSyntaxOnly`): use `as const`
  objects and explicit fields.
- `Array<T>` / `ReadonlyArray<T>`, never `T[]`.
- `unknown` + a type guard (`checkIsX(value): value is X`) or a schema decode instead of `any` or `as`.
- Guard clauses and early returns rather than nested `else`.
- Constants: UPPER_SNAKE, grouped per domain in `consts.ts` (e.g. `PATIENT_CREATE_DEFAULT_VALUES`),
  exported as `as const` objects.
- Utility modules are static-only classes named `<Topic>Utils` / `<Feature>Helper`, one per file,
  with a JSDoc header and `@example`.
- Comments explain _why_, not _what_. Keep JSDoc for public helpers.
