import { tokenStore } from './tokenStore.js';

let handleEnd = () => {};

/**
 * Registers who is told when the server ends the session.
 * @param {(message: string) => void} handler
 * @returns {() => void} unregisters it
 */
export function onSessionEnd(handler) {
  handleEnd = handler;
  return () => {
    handleEnd = () => {};
  };
}

/** Forgets the token and tells the app why the session is over. */
export function endSession(message) {
  tokenStore.clear();
  handleEnd(message);
}
