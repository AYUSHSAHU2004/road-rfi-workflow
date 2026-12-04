/**
 * Coverage of the API from the unit and the integration tests together (npm run test:coverage).
 * The target is 85 % for the services, repositories and rules in src/modules and the shared
 * middleware in src/common; entry points, migrations and seeds are left out.
 */
const TARGET = { statements: 85, branches: 85, functions: 85, lines: 85 };

export default {
  projects: ['<rootDir>/jest.config.js', '<rootDir>/jest.integration.config.js'],
  coverageProvider: 'v8',
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/server.js',
    '!src/db/migrations/**',
    '!src/db/seeds/**',
    '!src/db/{seed,ping,usersState}.js',
  ],
  coverageReporters: ['text-summary', 'text', 'lcov', 'json-summary'],
  // A global option: the one of the integration project does not count in a multi-project run.
  testTimeout: 30_000,
  coverageThreshold: {
    './src/modules/': TARGET,
    './src/common/': TARGET,
  },
};
