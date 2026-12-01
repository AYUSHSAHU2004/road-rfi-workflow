const systemNow = () => new Date();

/** Guards the test-only functions of the clock. */
function assertNotProduction() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('The clock cannot be changed in production');
  }
}

/** The only source of "now" in the API, so tests can control time. */
export const clock = {
  now: systemNow,

  /**
   * Freezes the clock. Tests only.
   * @param {Date} date
   */
  setNow(date) {
    assertNotProduction();
    clock.now = () => new Date(date);
  },

  /** Goes back to the real time. Tests only. */
  reset() {
    assertNotProduction();
    clock.now = systemNow;
  },
};
