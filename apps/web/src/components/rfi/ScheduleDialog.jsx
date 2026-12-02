import { useState } from 'react';
import { scheduleRfi } from '../../api/rfis.js';
import { formatDateTimeIST } from '../../lib/format.js';
import { fromIstInput, toIstInput, tomorrowAtIST } from '../../lib/istTime.js';
import Field from '../ui/Field.jsx';
import { Input } from '../ui/inputs.jsx';
import ActionDialog from './ActionDialog.jsx';
import TextField from './TextField.jsx';

const DEFAULT_HOUR = 10;

/** Says what is wrong with the time of the visit; a past time is told at once. */
function checkVisit(time, mustBeGiven) {
  if (time === null) return mustBeGiven ? 'Choose the date and time of the visit' : undefined;
  return time < new Date() ? 'The visit cannot be in the past' : undefined;
}

/**
 * Plans the site visit; the engineer who does it becomes the assigned engineer.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function ScheduleDialog({ rfi, onClose, onRun }) {
  const [text, setText] = useState(() => tomorrowAtIST(DEFAULT_HOUR));
  const [note, setNote] = useState('');
  const [isChecked, setIsChecked] = useState(false);
  const visit = fromIstInput(text);
  const error = checkVisit(visit, isChecked);

  const handleSubmit = () => {
    setIsChecked(true);
    if (checkVisit(visit, true)) return undefined;
    const input = { id: rfi.id, version: rfi.version, scheduledAt: visit.toISOString(), note };
    return onRun(
      () => scheduleRfi(input),
      (result) => `${result.displayNo} scheduled for ${formatDateTimeIST(result.scheduledAt)}`,
    );
  };

  return (
    <ActionDialog
      title={`Schedule ${rfi.displayNo}`}
      submitLabel="Schedule"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <Field label="Site visit (IST)" error={error} required>
        {(props) => (
          <Input
            {...props}
            type="datetime-local"
            min={toIstInput(new Date())}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <TextField label="Note for the contractor" value={note} onChange={setNote} />
    </ActionDialog>
  );
}
