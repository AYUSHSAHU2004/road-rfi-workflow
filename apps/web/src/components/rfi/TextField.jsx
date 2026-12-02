import Field from '../ui/Field.jsx';
import { Textarea } from '../ui/inputs.jsx';

const MAX_TEXT = 2000;
const MIN_TEXT = 5;

/**
 * Says what is wrong with a text the API wants of at least 5 characters.
 * @returns {string | undefined}
 */
export const checkRequiredText = (text) =>
  text.trim().length < MIN_TEXT ? `Write at least ${MIN_TEXT} characters` : undefined;

/**
 * Text of a decision, with its counter.
 * @param {{
 *   label: string,
 *   value: string,
 *   onChange: (text: string) => void,
 *   error?: string,
 *   hint?: string,
 *   required?: boolean,
 * }} props
 */
export default function TextField({ label, value, onChange, error, hint, required = false }) {
  const counter = `${value.length} of ${MAX_TEXT} characters`;
  return (
    <Field
      label={label}
      error={error}
      hint={hint ? `${hint} ${counter}` : counter}
      required={required}
    >
      {(props) => (
        <Textarea
          {...props}
          maxLength={MAX_TEXT}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}
