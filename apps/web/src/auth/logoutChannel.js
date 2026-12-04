import { newIdempotencyKey } from '../lib/idempotencyKey.js';

const CHANNEL = 'rfi-auth';
const LOGOUT = 'logout';

/** Names this tab: a channel also hears what other channel objects of the same tab send. */
const TAB_ID = newIdempotencyKey();

/** Opens the channel the tabs of this app share, or null where the browser has none. */
const open = () => (typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL));

/** Tells the other open tabs that the user logged out here. */
export function announceLogout() {
  const channel = open();
  channel?.postMessage({ type: LOGOUT, tab: TAB_ID });
  channel?.close();
}

/**
 * Calls the handler when the user logs out in another tab of this app.
 * @param {() => void} handler
 * @returns {() => void} stops listening
 */
export function onLogoutElsewhere(handler) {
  const channel = open();
  if (!channel) return () => {};
  channel.onmessage = ({ data }) => {
    if (data?.type === LOGOUT && data.tab !== TAB_ID) handler();
  };
  return () => channel.close();
}
