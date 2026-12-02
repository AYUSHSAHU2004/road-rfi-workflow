/** Days behind up to which a layer is only a little late. */
export const SMALL_DELAY_DAYS = 15;

const days = (count) => `${count} ${count === 1 ? 'day' : 'days'}`;

/**
 * Tells how a layer stands against its plan, as text and a tone for its badge.
 * @param {{ status: string, daysBehind: number | null }} comparison of GET planned-vs-actual
 * @returns {{ label: string, tone: 'good' | 'late' | 'veryLate' | 'none' }}
 */
export function describePlanStatus({ status, daysBehind }) {
  if (status === 'NO_PLAN') return { label: 'No plan', tone: 'none' };
  if (status === 'AHEAD_OF_PLAN') return { label: 'Plan done', tone: 'good' };
  if (daysBehind === 0) return { label: 'On track', tone: 'good' };
  if (daysBehind < 0) return { label: `${days(-daysBehind)} ahead`, tone: 'good' };
  const tone = daysBehind > SMALL_DELAY_DAYS ? 'veryLate' : 'late';
  return { label: `${days(daysBehind)} behind`, tone };
}

/** Formats a share of the package, for example "16.3%". */
export const formatPercent = (percent) => `${percent.toFixed(1)}%`;
