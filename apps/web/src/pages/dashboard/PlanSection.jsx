import clsx from 'clsx';
import { useState } from 'react';
import ButtonLink from '../../components/ui/ButtonLink.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import { maxKm } from '../../lib/chartData.js';
import PlanBadge from './PlanBadge.jsx';
import PlanChart, { ChartLegend } from './PlanChart.jsx';

/** The layer to show first: the most behind, else the first with a plan. */
function chooseLayer(layers) {
  const behind = layers.filter(({ status }) => status === 'BEHIND');
  const mostBehind = behind.sort((a, b) => b.daysBehind - a.daysBehind)[0];
  const planned = layers.find(({ status }) => status !== 'NO_PLAN');
  return (mostBehind ?? planned ?? layers[0]).layer.code;
}

function LayerTabs({ layers, current, onSelect }) {
  return (
    <div role="tablist" aria-label="Layer" className="flex flex-wrap gap-1">
      {layers.map(({ layer }) => (
        <button
          key={layer.code}
          type="button"
          role="tab"
          aria-selected={layer.code === current}
          onClick={() => onSelect(layer.code)}
          className={clsx(
            'rounded-md px-3 py-1.5 font-mono text-sm',
            layer.code === current
              ? 'bg-brand-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
          )}
        >
          {layer.code}
        </button>
      ))}
    </div>
  );
}

/** Six small charts on the same scale, so that layers can be compared. */
function SmallMultiples({ layers, asOn }) {
  const yMax = maxKm(layers);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {layers.map((comparison) => (
        <section
          key={comparison.layer.code}
          aria-label={`${comparison.layer.code} planned vs actual`}
          className="rounded-md border border-slate-200 p-3"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="font-mono text-sm font-semibold">{comparison.layer.code}</h3>
            <PlanBadge comparison={comparison} />
          </div>
          <PlanChart comparison={comparison} asOn={asOn} yMax={yMax} height={160} compact />
        </section>
      ))}
    </div>
  );
}

/**
 * Planned against actual km, one layer at a time or all at once.
 * @param {{ data?: { asOn: string, layers: object[] }, canUploadPlan: boolean }} props
 */
export default function PlanSection({ data, canUploadPlan }) {
  const [selected, setSelected] = useState(null);
  const [isShowingAll, setIsShowingAll] = useState(false);

  if (!data) {
    return (
      <Card title="Planned vs actual">
        <div aria-hidden="true" className="h-72 animate-pulse rounded bg-slate-100" />
      </Card>
    );
  }

  const { layers, asOn } = data;
  if (layers.every(({ status }) => status === 'NO_PLAN')) {
    return (
      <Card title="Planned vs actual">
        <EmptyState
          icon="calendar"
          title="No plan yet — upload one"
          text="Upload the monthly plan to compare it with the approved work."
          action={canUploadPlan && <ButtonLink to="/plans">Upload a plan</ButtonLink>}
        />
      </Card>
    );
  }

  const code = selected ?? chooseLayer(layers);
  const comparison = layers.find(({ layer }) => layer.code === code);
  const toggle = (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={isShowingAll}
        onChange={(event) => setIsShowingAll(event.target.checked)}
        className="h-4 w-4 rounded border-slate-300"
      />
      Show all layers
    </label>
  );

  return (
    <Card title="Planned vs actual" actions={toggle}>
      <div className="space-y-4">
        {isShowingAll ? (
          <SmallMultiples layers={layers} asOn={asOn} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <LayerTabs layers={layers} current={code} onSelect={setSelected} />
              <PlanBadge comparison={comparison} />
            </div>
            {comparison.status === 'NO_PLAN' && (
              <p className="text-sm text-slate-600">There is no plan for {code}.</p>
            )}
            <PlanChart comparison={comparison} asOn={asOn} />
          </>
        )}
        <ChartLegend />
      </div>
    </Card>
  );
}
