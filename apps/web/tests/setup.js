import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Tests of whole pages need more than the usual second on a busy machine.
configure({ asyncUtilTimeout: 5000 });
