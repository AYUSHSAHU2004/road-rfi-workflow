/**
 * The variant of the assignment that this build implements (A, B, C or D), set in Phase 23. Screens
 * that depend on it read these flags.
 */
export const VARIANT = null;

/** Curing hours of the layers matter only in variant A. */
export const SHOW_CURING_HOURS = VARIANT === 'A';
