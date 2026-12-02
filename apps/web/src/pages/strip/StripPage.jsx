import { ROLES, toDateIST } from '@rfi/shared';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStrip } from '../../api/hooks/useStrip.js';
import { useAuth } from '../../auth/AuthContext.js';
import SegmentPanel from '../../components/strip/SegmentPanel.jsx';
import { readFocus } from '../../components/strip/stripFocus.js';
import { STRIP_STATUSES, styleOf } from '../../components/strip/stripStatus.js';
import StripView from '../../components/strip/StripView.jsx';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Field from '../../components/ui/Field.jsx';
import { Select } from '../../components/ui/inputs.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { usePackage } from '../../packages/PackageContext.js';

function HighlightSelect({ value, onChange }) {
  return (
    <Field label="Highlight">
      {(props) => (
        <Select {...props} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">All statuses</option>
          {STRIP_STATUSES.map((status) => (
            <option key={status} value={status}>
              {styleOf(status).label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** Downloads the strip as PNG; tells when it did not work. */
function ExportButton({ layers, pkg }) {
  const [isBusy, setIsBusy] = useState(false);
  const toast = useToast();
  const handleClick = async () => {
    setIsBusy(true);
    try {
      const rows = [...layers].sort((a, b) => b.layer.seq - a.layer.seq);
      const bounds = { from: pkg.startCh, to: pkg.endCh };
      // Loaded on the first click: it needs the server renderer of React, which is large.
      const { exportStripPng } = await import('../../components/strip/exportPng.jsx');
      await exportStripPng({ rows, bounds, packageCode: pkg.code, day: toDateIST(new Date()) });
    } catch (err) {
      toast.error(err.message);
    }
    setIsBusy(false);
  };
  return (
    <Button variant="secondary" loading={isBusy} onClick={handleClick}>
      Export PNG
    </Button>
  );
}

/** The whole road of the selected package, layer by layer; a segment opens its RFIs. */
export default function StripPage() {
  const { selected: pkg, isLoading } = usePackage();
  const { hasRole } = useAuth();
  const strip = useStrip(pkg?.id);
  const [highlight, setHighlight] = useState('');
  const [chosen, setChosen] = useState(null);
  const [params] = useSearchParams();
  const focusText = params.get('focus');
  const focus = useMemo(() => readFocus(focusText), [focusText]);

  const bounds = useMemo(() => pkg && { from: pkg.startCh, to: pkg.endCh }, [pkg]);
  const layers = strip.data?.layers;
  // The segment again from the newest data, so the panel follows a reload.
  const segment =
    chosen &&
    layers
      ?.find(({ layer }) => layer.code === chosen.layerCode)
      ?.segments.find(({ from, to }) => from === chosen.from && to === chosen.to);

  if (!isLoading && !pkg) {
    return (
      <>
        <PageHeader title="Strip view" />
        <EmptyState title="You have no package" />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Strip view"
        subtitle={pkg && `${pkg.code} – ${pkg.name}, ${pkg.startChLabel} to ${pkg.endChLabel}`}
        actions={
          <div className="flex items-end gap-3">
            <HighlightSelect value={highlight} onChange={setHighlight} />
            {layers && <ExportButton layers={layers} pkg={pkg} />}
          </div>
        }
      />
      <ErrorBanner error={strip.error} />
      {layers ? (
        <StripView
          key={focusText ?? ''}
          focus={focus}
          layers={layers}
          bounds={bounds}
          highlight={highlight || null}
          onSelect={(layerCode, { from, to }) => setChosen({ layerCode, from, to })}
        />
      ) : (
        !strip.error && (
          <div aria-hidden="true" className="h-72 animate-pulse rounded-lg bg-slate-100" />
        )
      )}
      {segment && (
        <SegmentPanel
          key={`${chosen.layerCode} ${chosen.from}`}
          pkg={pkg}
          layers={layers}
          layerCode={chosen.layerCode}
          segment={segment}
          canRaise={hasRole(ROLES.CONTRACTOR)}
          onClose={() => setChosen(null)}
        />
      )}
    </>
  );
}
