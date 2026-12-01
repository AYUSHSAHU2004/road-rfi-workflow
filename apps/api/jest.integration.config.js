import baseConfig from './jest.config.js';

export default {
  ...baseConfig,
  testMatch: ['<rootDir>/tests/integration/**/*.test.js'],
  globalSetup: '<rootDir>/tests/helpers/globalSetup.js',
  globalTeardown: '<rootDir>/tests/helpers/globalTeardown.js',
  setupFiles: [...baseConfig.setupFiles, '<rootDir>/tests/helpers/useTestDb.js'],
  testTimeout: 30_000,
};
