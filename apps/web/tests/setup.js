import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Tests of whole pages need more than the usual second on a busy machine.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no pointer events; mouse events carry the same coordinates and buttons.
if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  };
}
