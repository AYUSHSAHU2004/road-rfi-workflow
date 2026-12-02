import { useId } from 'react';
import { formatKmValue } from '../../lib/format.js';
import { formatPercent } from '../../lib/planStatus.js';
import PlanBadge from './PlanBadge.jsx';

const MAX_PERCENT = 100;

/**
 * Km done of one layer (and, variant B, km at risk), its share of the package and how it stands against the plan.
 * @param {{
 *   progress: {
 *     layer: { code: string, name: string }, doneKm: number, atRiskKm: number, percent: number,
 *   },
 *   comparison?: { status: string, daysBehind: number | null, todayPlannedKm: number },
 * }} props comparison is missing while the plan is loading
 */
export default function LayerCard({ progress, comparison }) {
  const titleId = useId();
  const { layer, doneKm, atRiskKm, percent } = progress;
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h3 id={titleId} className="text-sm font-semibold text-slate-700">
        <span className="font-mono">{layer.code}</span>{' '}
        <span className="font-normal text-slate-500">{layer.name}</span>
      </h3>
      <p className="mt-2 text-2xl font-bold tabular-nums">{formatKmValue(doneKm)}</p>
      {atRiskKm > 0 && (
        <p className="text-sm font-medium tabular-nums text-red-800">
          done · <span className="whitespace-nowrap">{formatKmValue(atRiskKm)}</span> at risk
        </p>
      )}
      <p className="mt-1 text-sm tabular-nums text-slate-600">
        {formatPercent(percent)} of the package
      </p>
      <div
        role="progressbar"
        aria-label={`${layer.code} done`}
        aria-valuemin={0}
        aria-valuemax={MAX_PERCENT}
        aria-valuenow={percent}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-brand-700"
          style={{ width: `${Math.min(percent, MAX_PERCENT)}%` }}
        />
      </div>
      {comparison && (
        <div className="mt-3 space-y-1">
          <PlanBadge comparison={comparison} />
          {comparison.status !== 'NO_PLAN' && (
            <p className="text-xs tabular-nums text-slate-500">
              Planned to date:{' '}
              <span className="whitespace-nowrap">{formatKmValue(comparison.todayPlannedKm)}</span>
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/** Grey card while the numbers load. */
export function LayerCardSkeleton() {
  return (
    <div aria-hidden="true" className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
      <div className="mt-3 h-7 w-28 animate-pulse rounded bg-slate-200" />
      <div className="mt-3 h-1.5 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 h-5 w-24 animate-pulse rounded-full bg-slate-200" />
    </div>
  );
}
