import { useId, useState } from 'react';
import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Modal from './Modal.jsx';

/** Message of an error of the API, with the fields it names. */
function DialogError({ error }) {
  if (!error) return null;
  const fields = error.details?.fields ?? [];
  return (
    <div className="mb-4">
      <Alert kind="error">
        <p>{error.message}</p>
        {fields.length > 0 && (
          <ul className="mt-1 list-disc pl-5">
            {fields.map(({ field, message }) => (
              <li key={field}>
                {field}: {message}
              </li>
            ))}
          </ul>
        )}
      </Alert>
    </div>
  );
}

/**
 * Dialog with a form, for example one action on an RFI or an admin change. onSubmit returns the request, or nothing when
 * the dialog shows a problem of its own; errors of the request are shown inside.
 * @param {{
 *   title: string,
 *   submitLabel: string,
 *   variant?: 'primary' | 'danger',
 *   disabled?: boolean,
 *   onSubmit: () => Promise<void> | undefined,
 *   onClose: () => void,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function FormDialog({
  title,
  submitLabel,
  variant = 'primary',
  disabled = false,
  onSubmit,
  onClose,
  children,
}) {
  const formId = useId();
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    // Nothing is sent when the dialog found a problem itself.
    const sending = onSubmit();
    if (!sending) return;
    setIsSending(true);
    try {
      await sending;
    } catch (err) {
      setError(err);
    } finally {
      setIsSending(false);
    }
  };

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isSending}>
        Cancel
      </Button>
      <Button type="submit" form={formId} variant={variant} loading={isSending} disabled={disabled}>
        {submitLabel}
      </Button>
    </>
  );
  return (
    <Modal open title={title} onClose={onClose} footer={footer}>
      <DialogError error={error} />
      <form id={formId} noValidate onSubmit={handleSubmit} className="space-y-4">
        {children}
      </form>
    </Modal>
  );
}
