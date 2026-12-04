import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Tests of whole pages need more than the usual second on a busy machine, and the first one that
// opens a split-off page also loads its code.
configure({ asyncUtilTimeout: 15_000 });

/**
 * Every test starts on the same day and time (2 Dec 2026, 10:00 IST), so dates, ages and "today"
 * do not depend on when the tests run. Only Date is replaced; the clock goes on running, and
 * timers stay real unless a test fakes them itself.
 */
export const TEST_NOW = new Date('2026-12-02T04:30:00.000Z');

/** Puts the date back on the test clock, also after a test that faked its own timers. */
export function useTestClock(now = TEST_NOW) {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true, now });
}

beforeEach(() => useTestClock());
afterEach(() => vi.useRealTimers());

// jsdom has no pointer events; mouse events carry the same coordinates and buttons.
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };
}

// jsdom has no ResizeObserver, which charts use to follow the size of their box.
if (!window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserver {
    observe() {}

    unobserve() {}

    disconnect() {}
  };
}
