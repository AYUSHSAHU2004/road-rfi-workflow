import { toDateIST } from '@rfi/shared';
import { useState } from 'react';
import { useLayers } from '../../api/hooks/useLayers.js';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { usePackage } from '../../packages/PackageContext.js';
import PlanGrid from './PlanGrid.jsx';
import PlanUpload from './PlanUpload.jsx';

/** Monthly plan of the selected package: upload a file, or change one month by hand. */
export default function PlansPage() {
  const { selected: pkg, isLoading } = usePackage();
  const layers = useLayers();
  const [month, setMonth] = useState(() => toDateIST(new Date()).slice(0, 7));

  if (!isLoading && !pkg) {
    return (
      <>
        <PageHeader title="Monthly plan" />
        <EmptyState title="You are not assigned to a package" />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Monthly plan"
        subtitle={pkg && `${pkg.code} – ${pkg.name}: planned km per layer and month`}
      />
      <ErrorBanner error={layers.error} />
      {pkg && layers.data ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <PlanUpload pkg={pkg} layerCodes={layers.data.map(({ code }) => code)} month={month} />
          <PlanGrid pkg={pkg} layers={layers.data} month={month} onMonthChange={setMonth} />
        </div>
      ) : (
        !layers.error && <Spinner />
      )}
    </>
  );
}
