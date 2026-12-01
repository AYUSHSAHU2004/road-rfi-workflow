export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  collectCoverageFrom: ['src/chainage.js', 'src/intervals.js', 'src/stateMachine.js'],
  coverageThreshold: {
    global: { lines: 95, branches: 95 },
    './src/stateMachine.js': { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
