import { contains } from '@rfi/shared';
import { useState } from 'react';
import { revokeRfi } from '../../api/rfis.js';
import { formatChainage, formatRange } from '../../lib/chainage.js';
import ChainageRangeInput from '../chainage/ChainageRangeInput.jsx';
import RangeSelector from '../chainage/RangeSelector.jsx';
import Alert from '../ui/Alert.jsx';
import Field from '../ui/Field.jsx';
import FormDialog from '../ui/FormDialog.jsx';
import { Input } from '../ui/inputs.jsx';
import TextField, { checkRequiredText } from './TextField.jsx';

const STEP_M = 10;

/**
 * Says why this part cannot be revoked; the API checks it again.
 * @returns {string | null} null when it can
 */
export function findRevokeProblem(part, whole) {
  if (part.from === null || part.to === null) return 'Enter where the revoked part starts and ends';
  if (part.to <= part.from) return 'The revoked part must end after it starts';
  if (!contains(whole, part)) return `The revoked part must lie within ${formatRange(whole)}`;
  return null;
}

/**
 * Variant B: takes back an approval after a failed lab test, for the whole RFI or one part. Work
 * of the layers above on that stretch becomes at risk.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function RevokeDialog({ rfi, onClose, onRun }) {
  const whole = { from: rfi.chFrom, to: rfi.chTo };
  const [labTestRef, setLabTestRef] = useState('');
  const [reason, setReason] = useState('');
  const [isPart, setIsPart] = useState(false);
  const [part, setPart] = useState(whole);
  const [isChecked, setIsChecked] = useState(false);
  const problem = isPart ? findRevokeProblem(part, whole) : null;
  const labTestError = isChecked && !labTestRef.trim() ? 'Enter the lab test reference' : undefined;
  const isWhole = !isPart || (part.from === whole.from && part.to === whole.to);

  const handleSubmit = () => {
    setIsChecked(true);
    if (problem || !labTestRef.trim() || checkRequiredText(reason)) return undefined;
    const input = { id: rfi.id, version: rfi.version, labTestRef, reason };
    if (!isWhole) {
      input.revokedFrom = formatChainage(part.from);
      input.revokedTo = formatChainage(part.to);
    }
    return onRun(
      () => revokeRfi(input),
      ({ revoked }) =>
        `${revoked.displayNo} revoked on ${revoked.chFromLabel} – ${revoked.chToLabel}`,
    );
  };

  return (
    <FormDialog
      title={`Revoke ${rfi.displayNo}`}
      submitLabel="Revoke approval"
      variant="danger"
      disabled={problem !== null}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <Alert kind="warning">
        The stretch stops counting as done. Work of the layers above on it becomes at risk until a
        new RFI for this layer is approved there.
      </Alert>
      <Field label="Lab test reference" required error={labTestError}>
        {(props) => (
          <Input
            {...props}
            maxLength={100}
            value={labTestRef}
            onChange={(event) => setLabTestRef(event.target.value)}
          />
        )}
      </Field>
      <TextField
        label="Reason"
        hint="The contractor sees it."
        required
        value={reason}
        onChange={setReason}
        error={isChecked ? checkRequiredText(reason) : undefined}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isPart}
          onChange={(event) => setIsPart(event.target.checked)}
          className="h-4 w-4 rounded border-slate-300"
        />
        Revoke only a part of {formatRange(whole)}
      </label>
      {isPart && (
        <>
          <RangeSelector
            whole={whole}
            value={part}
            onChange={setPart}
            step={STEP_M}
            label="Revoked part"
          />
          <ChainageRangeInput label="Revoked part" value={part} onChange={setPart} required />
          {problem && <Alert kind="warning">{problem}</Alert>}
        </>
      )}
    </FormDialog>
  );
}
