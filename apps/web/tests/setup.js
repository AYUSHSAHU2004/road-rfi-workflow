import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Tests of whole pages need more than the usual second on a busy machine, and the first one that
// opens a split-off page also loads its code.
configure({ asyncUtilTimeout: 15_000 });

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
