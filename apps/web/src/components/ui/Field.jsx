import { useId } from 'react';

/**
 * Label, hint and error around one form control. The control gets its id and aria attributes:
 * <Field label="Email" error={error}>{(props) => <Input {...props} />}</Field>
 * @param {{
 *   label: string,
 *   error?: string,
 *   hint?: string,
 *   required?: boolean,
 *   children: (props: object) => import('react').ReactNode,
 * }} props
 */
export default function Field({ label, error, hint, required = false, children }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required && (
          <span aria-hidden="true" className="text-status-rejected">
            {' '}
            *
          </span>
        )}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? noteId : undefined,
        'aria-required': required || undefined,
      })}
      {note && (
        <p
          id={noteId}
          role={error ? 'alert' : undefined}
          className={`mt-1 text-sm ${error ? 'text-status-rejected' : 'text-slate-500'}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
