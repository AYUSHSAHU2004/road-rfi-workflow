import { ROLES, toDateIST } from '@rfi/shared';
import { useSearchParams } from 'react-router-dom';
import { usePlannedVsActual, useProgress, useSummary } from '../../api/hooks/useDashboard.js';
import { useAuth } from '../../auth/AuthContext.js';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Field from '../../components/ui/Field.jsx';
import { Input } from '../../components/ui/inputs.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { formatDateTimeIST } from '../../lib/format.js';
import { usePackage } from '../../packages/PackageContext.js';
import LayerCard, { LayerCardSkeleton } from './LayerCard.jsx';
import PlanSection from './PlanSection.jsx';
import SummaryTiles from './SummaryTiles.jsx';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LAYER_COUNT = 6;

/** The "as on" day of the address; anything not a past or present day means today. */
function readAsOn(text, today) {
  if (!DAY_PATTERN.test(text ?? '') || text >= today) return null;
  return Number.isNaN(new Date(`${text}T00:00:00Z`).getTime()) ? null : text;
}

/** Day of the figures; in the address as ?asOn=, left out for today. */
function AsOnPicker({ asOn, today, onChange }) {
  return (
    <div className="flex items-end gap-2">
      <Field label="As on">
        {(props) => (
          <Input
            {...props}
            type="date"
            max={today}
            value={asOn ?? today}
            onChange={(event) => {
              const day = event.target.value;
              if (DAY_PATTERN.test(day) && day <= today) onChange(day);
            }}
          />
        )}
      </Field>
      {asOn && (
        <Button variant="secondary" onClick={() => onChange(today)}>
          Today
        </Button>
      )}
    </div>
  );
}

/** How much of each layer is built, whether it is on plan, and what needs attention. */
export default function DashboardPage() {
  const { selected, isLoading } = usePackage();
  const { hasRole } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = toDateIST(new Date());
  const asOn = readAsOn(params.get('asOn'), today);

  const packageId = selected?.id;
  const progress = useProgress(packageId, asOn);
  const plan = usePlannedVsActual(packageId, asOn);
  const summary = useSummary(packageId);
  const queries = [progress, plan, summary];
  const updatedAt = Math.max(...queries.map((query) => query.dataUpdatedAt));
  const error = queries.find((query) => query.error)?.error;

  const changeAsOn = (day) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (day === today) next.delete('asOn');
        else next.set('asOn', day);
        return next;
      },
      { replace: true },
    );

  if (!isLoading && !selected) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <EmptyState title="You are not assigned to a package" />
      </>
    );
  }

  const comparisonOf = (code) => plan.data?.layers.find(({ layer }) => layer.code === code);
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={
          selected && (
            <>
              <span className="font-semibold text-slate-800">{selected.code}</span> {selected.name}
              {updatedAt > 0 && (
                <span className="block text-xs">Updated {formatDateTimeIST(updatedAt)}</span>
              )}
            </>
          )
        }
        actions={<AsOnPicker asOn={asOn} today={today} onChange={changeAsOn} />}
      />
      <div className="space-y-6">
        <ErrorBanner error={error} />
        <section
          aria-label="Layers"
          className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6"
        >
          {progress.data
            ? progress.data.layers.map((layerProgress) => (
                <LayerCard
                  key={layerProgress.layer.code}
                  progress={layerProgress}
                  comparison={comparisonOf(layerProgress.layer.code)}
                />
              ))
            : Array.from({ length: LAYER_COUNT }, (_, i) => <LayerCardSkeleton key={i} />)}
        </section>
        <SummaryTiles summary={summary.data} />
        <PlanSection data={plan.data} canUploadPlan={hasRole(ROLES.PM, ROLES.ADMIN)} />
      </div>
    </>
  );
}
