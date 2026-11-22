/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  packageManager: 'npm',
  reporters: ['html', 'clear-text', 'progress'],
  testRunner: 'command',
  commandRunner: {
    command: 'npm run test:unit',
  },
  mutate: ['src/lib/pricing.ts', 'src/lib/security.ts'],
  coverageAnalysis: 'off',
  thresholds: {
    high: 85,
    low: 70,
    break: 60,
  },
};

export default config;
