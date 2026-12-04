/** Coverage target of the shared rules: 95 %; the state machine must be fully covered. */
const TARGET = { statements: 95, branches: 95, functions: 95, lines: 95 };

export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  coverageProvider: 'v8',
  collectCoverageFrom: ['src/**/*.js', '!src/index.js'],
  coverageReporters: ['text-summary', 'text', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: TARGET,
    './src/stateMachine.js': { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
