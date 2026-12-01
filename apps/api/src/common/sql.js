/** Builds a LIKE pattern that finds a text anywhere; its wildcards are taken literally. */
export const containing = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
