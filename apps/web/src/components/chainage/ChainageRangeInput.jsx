import { useId } from 'react';
import ChainageInput from './ChainageInput.jsx';

const ORDER_ERROR = 'Must be after the start';

/**
 * Two chainage inputs for the start and end of a stretch, with its length.
 * @param {{
 *   value: { from: number | null, to: number | null },
 *   onChange: (value: { from: number | null, to: number | null }) => void,
 *   label?: string,
 *   errors?: { from?: string, to?: string },
 *   required?: boolean,
 * }} props
 */
export default function ChainageRangeInput({
  value,
  onChange,
  label = 'Stretch',
  errors = {},
  required = false,
}) {
  const lengthId = useId();
  const { from, to } = value;
  const isComplete = from !== null && to !== null;
  const isReversed = isComplete && to <= from;

  return (
    <fieldset aria-describedby={lengthId}>
      <legend className="sr-only">{label}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChainageInput
          label="From"
          value={from}
          error={errors.from}
          required={required}
          onChange={(metres) => onChange({ from: metres, to })}
        />
        <ChainageInput
          label="To"
          value={to}
          error={isReversed ? ORDER_ERROR : errors.to}
          required={required}
          onChange={(metres) => onChange({ from, to: metres })}
        />
      </div>
      <p id={lengthId} className="mt-2 text-sm text-slate-600">
        Length: <strong>{isComplete && !isReversed ? `${to - from} m` : '–'}</strong>
      </p>
    </fieldset>
  );
}
