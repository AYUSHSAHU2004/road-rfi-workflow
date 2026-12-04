export default {
  testEnvironment: 'node',
  transform: {},
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  coverageProvider: 'v8',
  testMatch: ['<rootDir>/tests/unit/**/*.test.js'],
};
