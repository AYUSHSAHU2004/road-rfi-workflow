let accessToken = null;

/** Access token kept in memory only, so it is gone after a page reload. */
export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token;
  },
  clear: () => {
    accessToken = null;
  },
};
