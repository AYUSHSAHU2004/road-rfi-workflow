import { useState } from 'react';
import { formatChainage, isValidChainage, parseChainage } from '../../lib/chainage.js';
import Field from '../ui/Field.jsx';
import { Input } from '../ui/inputs.jsx';

const FORMAT_ERROR = 'Use km+m with 3 metre digits, like 12+030';

const toText = (metres) => (metres === null ? '' : formatChainage(metres));
const toMetres = (text) => (isValidChainage(text) ? parseChainage(text) : null);

/**
 * Text input for a chainage. It takes and emits metres; null stands for empty or not valid.
 * @param {{
 *   label: string,
 *   value: number | null,
 *   onChange: (metres: number | null) => void,
 *   error?: string,
 *   hint?: string,
 *   required?: boolean,
 * }} props error is shown while the text itself is fine
 */
export default function ChainageInput({ label, value, onChange, error, hint, required, ...props }) {
  const [text, setText] = useState(toText(value));
  const [lastValue, setLastValue] = useState(value);

  // A new value from outside replaces the text; the echo of what was just typed does not.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== null && value !== toMetres(text)) setText(toText(value));
  }

  const isWrong = text.trim() !== '' && toMetres(text) === null;

  const handleChange = (event) => {
    setText(event.target.value);
    onChange(toMetres(event.target.value));
  };
  const handleBlur = () => {
    if (!isWrong) setText(toText(toMetres(text)));
  };

  return (
    <Field label={label} error={isWrong ? FORMAT_ERROR : error} hint={hint} required={required}>
      {(fieldProps) => (
        <Input
          {...props}
          {...fieldProps}
          inputMode="text"
          autoComplete="off"
          placeholder="12+030"
          value={text}
          onChange={handleChange}
          onBlur={handleBlur}
        />
      )}
    </Field>
  );
}
