import Button from '../../../components/ui/Button.jsx';
import Modal from '../../../components/ui/Modal.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';

/**
 * Shows a temporary password once, with a button to copy it.
 * @param {{ user: { name: string, email: string }, password: string, onClose: () => void }} props
 */
export default function PasswordDialog({ user, password, onClose }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      toast.success('Password copied');
    } catch {
      toast.error('Copying is not allowed here; select the password and copy it by hand');
    }
  };
  return (
    <Modal
      open
      title={`Temporary password for ${user.name}`}
      onClose={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-3 text-sm">
        <p>
          Give it to {user.name} ({user.email}). It is shown only this once; it stays valid until it
          is reset again.
        </p>
        <div className="flex items-center gap-2">
          <code
            aria-label="Temporary password"
            className="flex-1 select-all rounded-md bg-slate-100 px-3 py-2 font-mono text-base"
          >
            {password}
          </code>
          <Button variant="secondary" onClick={copy}>
            Copy
          </Button>
        </div>
      </div>
    </Modal>
  );
}
