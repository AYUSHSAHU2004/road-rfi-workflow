import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { sendAdmin } from '../../../api/hooks/useAdmin.js';
import Alert from '../../../components/ui/Alert.jsx';
import Button from '../../../components/ui/Button.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Field from '../../../components/ui/Field.jsx';
import { Input } from '../../../components/ui/inputs.jsx';
import Modal from '../../../components/ui/Modal.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';

const WORD = 'RESET';

/** Asks the admin to type RESET before everything is deleted. */
function ResetDialog({ onClose }) {
  const [text, setText] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const reset = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await sendAdmin('POST', 'reset-demo', { confirm: WORD });
      await queryClient.invalidateQueries();
      toast.success('The demo data is fresh again');
      onClose();
    } catch (err) {
      setError(err);
      setIsBusy(false);
    }
  };
  const footer = (
    <>
      <Button variant="secondary" onClick={onClose} disabled={isBusy}>
        Cancel
      </Button>
      <Button variant="danger" loading={isBusy} disabled={text !== WORD} onClick={reset}>
        Reset all data
      </Button>
    </>
  );
  return (
    <Modal open title="Reset the demo" onClose={onClose} footer={footer}>
      <div className="space-y-4 text-sm">
        <ErrorBanner error={error} />
        <p>
          All RFIs, plans, users and the audit log are deleted, and the demo data is loaded again.
          This cannot be undone.
        </p>
        <Field label={`Type ${WORD} to confirm`}>
          {(props) => (
            <Input
              {...props}
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
      </div>
    </Modal>
  );
}

/** Danger zone with the demo reset; only in builds made for the demo. */
export default function DemoReset() {
  const [isOpen, setIsOpen] = useState(false);
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return null;
  return (
    <section aria-labelledby="danger-zone" className="mt-10">
      <h2 id="danger-zone" className="mb-2 font-semibold text-status-rejected">
        Danger zone
      </h2>
      <Alert
        kind="error"
        title="Reset the demo data"
        action={
          <Button variant="danger" size="sm" onClick={() => setIsOpen(true)}>
            Reset demo
          </Button>
        }
      >
        Deletes everything, also the audit log, and loads the demo data again.
      </Alert>
      {isOpen && <ResetDialog onClose={() => setIsOpen(false)} />}
    </section>
  );
}
