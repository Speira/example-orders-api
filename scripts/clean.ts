import { globSync, rmSync } from 'node:fs';

const ARTIFACTS = ['dist', 'build', 'coverage', '.next', 'node_modules/.cache', '*.tsbuildinfo'];

for (const dir of ['.', ...globSync('packages/*/')]) {
  for (const artifact of ARTIFACTS) {
    for (const target of globSync(`${dir}/${artifact}`)) {
      rmSync(target, { recursive: true, force: true });
      console.info(`removed ${target}`);
    }
  }
}
