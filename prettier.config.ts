import type { Config } from 'prettier';

// Formatting only. Import order and code rules live in eslint.config.ts.
const config: Config = {
  arrowParens: 'always',
  bracketSameLine: true,
  endOfLine: 'lf',
  printWidth: 100,
  semi: true,
  singleQuote: true,
  tabWidth: 2,
  trailingComma: 'all',
  plugins: ['prettier-plugin-packagejson', 'prettier-plugin-jsdoc'],
  overrides: [
    {
      files: ['**/*.jsonc', '**/tsconfig*.json'],
      options: { trailingComma: 'none' },
    },
  ],
};

export default config;
