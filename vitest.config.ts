import { configDefaults, defineConfig } from 'vitest/config';

const INTEGRATION_TESTS = '**/*.integration.test.{ts,tsx}';

export default defineConfig({
  test: {
    // Files already run in parallel. Tests inside a file stay sequential: since Vitest 5,
    // `sequence.concurrent` makes assertions on shared per-suite state unreliable (and the
    // global `expect` is not safe in concurrent tests). Opt in per suite with
    // `describe.concurrent` where a suite is I/O bound and has no shared state.
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['packages/{shared,context,api,deployment}-*/test/**/*.test.ts'],
          exclude: [...configDefaults.exclude, INTEGRATION_TESTS],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'client',
          include: ['packages/client-*/test/**/*.test.{ts,tsx}'],
          exclude: [...configDefaults.exclude, INTEGRATION_TESTS],
          environment: 'jsdom',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: [`packages/*/test/${INTEGRATION_TESTS}`],
        },
      },
    ],
  },
});
