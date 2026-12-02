import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../../api/client.js';
import MiniStrip from '../../../components/chainage/MiniStrip.jsx';
import Alert from '../../../components/ui/Alert.jsx';
import { formatChainage } from '../../../lib/chainage.js';

const DELAY_MS = 400;

/** The value, once it has not changed for a moment; saves a call per key press. */
function useSettled(value) {
  const [settled, setSettled] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(JSON.parse(key)), DELAY_MS);
    return () => clearTimeout(timer);
  }, [key]);
  return settled;
}

/** Body of POST /rfis/check, or null while the form is not complete enough to ask. */
function toCheck({ packageId, layerCode, chFrom, chTo }, rfiId) {
  if (!packageId || !layerCode || chFrom === null || chTo === null || chTo <= chFrom) return null;
  const body = {
    packageId: Number(packageId),
    layerCode,
    chFrom: formatChainage(chFrom),
    chTo: formatChainage(chTo),
  };
  return rfiId === undefined ? body : { ...body, rfiId };
}

/** Variant D: the minimum length, and why a shorter stretch is allowed. */
function MinimumLength({ minimumLength }) {
  const { minLengthM, lengthM, fillsGap } = minimumLength;
  if (lengthM < minLengthM && fillsGap) {
    return (
      <p className="text-sm text-green-800">
        Fills a {lengthM} m gap between approved stretches — allowed although shorter than{' '}
        {minLengthM} m.
      </p>
    );
  }
  return <p className="text-sm text-slate-500">RFIs must cover at least {minLengthM} m.</p>;
}

/**
 * Asks the API while the contractor types whether the stretch could be submitted: the layer
 * below, other RFIs in the way and, with variant D on, the minimum length. The submit checks
 * again.
 * @param {{
 *   values: { packageId: string, layerCode: string, chFrom: number | null, chTo: number | null },
 *   rfiId?: number,
 * }} props rfiId of the draft being edited
 */
export default function StretchCheck({ values, rfiId }) {
  const body = useSettled(toCheck(values, rfiId));
  const { data } = useQuery({
    queryKey: ['rfis', 'check', body],
    queryFn: () => apiFetch('/rfis/check', { method: 'POST', body }),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
  });
  if (!body || !data) return null;

  const { problems, minimumLength } = data;
  return (
    <div aria-live="polite" className="space-y-2">
      {problems.length > 0 ? (
        <Alert kind="warning" title="This stretch would be refused">
          <ul className="space-y-1">
            {problems.map((problem) => (
              <li key={problem.code}>{problem.message}</li>
            ))}
          </ul>
        </Alert>
      ) : (
        <p className="text-sm font-medium text-green-800">This stretch can be submitted.</p>
      )}
      {problems.map(
        ({ code, details }) =>
          details?.missing && (
            <MiniStrip
              key={code}
              range={{ from: values.chFrom, to: values.chTo }}
              missing={details.missing}
              layer={details.layer}
            />
          ),
      )}
      {minimumLength && <MinimumLength minimumLength={minimumLength} />}
    </div>
  );
}
