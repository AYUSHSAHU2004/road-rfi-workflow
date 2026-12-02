import { useState } from 'react';
import { useRfi } from '../../api/hooks/useRfis.js';
import { partialApproveRfi } from '../../api/rfis.js';
import { formatChainage } from '../../lib/chainage.js';
import { describePartial, findPartProblem } from '../../lib/partial.js';
import ChainageRangeInput from '../chainage/ChainageRangeInput.jsx';
import RangeSelector from '../chainage/RangeSelector.jsx';
import Alert from '../ui/Alert.jsx';
import Spinner from '../ui/Spinner.jsx';
import ActionDialog from './ActionDialog.jsx';
import TextField, { checkRequiredText } from './TextField.jsx';

const STEP_M = 10;

/** First half of the stretch, so that the dialog starts with a part that can be approved. */
function firstHalf({ from, to }) {
  const half = Math.round((to - from) / 2 / STEP_M) * STEP_M;
  return { from, to: from + Math.max(half, STEP_M) };
}

/** Number of the first revision that a split creates: one counter for all revisions. */
const nextRevisionOf = (detail) => Math.max(...detail.revisionChain.map((r) => r.revision)) + 1;

/**
 * Approves one part of the stretch; the rest goes back to the contractor as new revisions.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function PartialApproveDialog({ rfi, onClose, onRun }) {
  const whole = { from: rfi.chFrom, to: rfi.chTo };
  const [part, setPart] = useState(() => firstHalf(whole));
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const { data: detail } = useRfi(rfi.id);
  const problem = findPartProblem(part, whole);

  const handleSubmit = () => {
    setIsChecked(true);
    if (problem || checkRequiredText(reason)) return undefined;
    const input = {
      id: rfi.id,
      version: rfi.version,
      approvedFrom: formatChainage(part.from),
      approvedTo: formatChainage(part.to),
      reason,
    };
    return onRun(
      () => partialApproveRfi(input),
      ({ approved }) => `${approved.displayNo} partly approved`,
    );
  };

  return (
    <ActionDialog
      title={`Partly approve ${rfi.displayNo}`}
      submitLabel="Approve part"
      disabled={problem !== null}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <RangeSelector
        whole={whole}
        value={part}
        onChange={setPart}
        step={STEP_M}
        label="Approved part"
      />
      <ChainageRangeInput label="Approved part" value={part} onChange={setPart} required />
      {problem ? (
        <Alert kind="warning">{problem}</Alert>
      ) : (
        <p role="status" className="rounded-md bg-slate-50 p-3 text-sm font-medium">
          {detail ? describePartial(part, whole, nextRevisionOf(detail)) : <Spinner />}
        </p>
      )}
      <TextField
        label="Reason for the rest"
        hint="The contractor sees it on the new revisions."
        required
        value={reason}
        onChange={setReason}
        error={isChecked ? checkRequiredText(reason) : undefined}
      />
    </ActionDialog>
  );
}
