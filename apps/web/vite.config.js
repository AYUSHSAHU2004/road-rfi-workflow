import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: { port: 3000, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['{src,tests}/**/*.test.{js,jsx}'],
  },
});
