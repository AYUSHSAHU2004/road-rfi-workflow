import clsx from 'clsx';
import { Link } from 'react-router-dom';

const TILE = 'block rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-colors';

function Tile({ label, value, to, isWarning = false }) {
  const content = (
    <>
      <span className="block text-sm text-slate-600">{label}</span>
      <span
        className={clsx(
          'mt-1 block text-2xl font-bold tabular-nums',
          isWarning && value > 0 && 'text-status-rejected',
        )}
      >
        {value ?? '…'}
      </span>
    </>
  );
  return to ? (
    <Link to={to} className={clsx(TILE, 'hover:border-brand-600 hover:bg-brand-50')}>
      {content}
    </Link>
  ) : (
    <div className={TILE}>{content}</div>
  );
}

/**
 * Counts of RFIs that need attention, right now (not as on the chosen day).
 * @param {{ summary?: object }} props summary of GET /packages/:id/summary, missing while loading
 */
export default function SummaryTiles({ summary }) {
  const open = summary && Object.values(summary.openRfis).reduce((sum, count) => sum + count, 0);
  return (
    <section
      aria-label="RFIs right now"
      className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5"
    >
      <Tile label="Open RFIs" value={open} to="/rfis?status=SUBMITTED,SCHEDULED,INSPECTED" />
      <Tile
        label="Overdue (over 48 h waiting)"
        value={summary?.overdueCount}
        to="/stuck"
        isWarning
      />
      <Tile
        label="Rejected, awaiting resubmission"
        value={summary?.rejectedAwaitingResubmit}
        to="/rfis?status=REJECTED"
        isWarning
      />
      <Tile label="Approved this week" value={summary?.approvedThisWeek} />
      <Tile label="At risk (layer below revoked)" value={summary?.atRiskCount} isWarning />
    </section>
  );
}
