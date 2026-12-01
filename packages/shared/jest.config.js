export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  collectCoverageFrom: ['src/chainage.js', 'src/intervals.js'],
  coverageThreshold: { global: { lines: 95, branches: 95 } },
};
