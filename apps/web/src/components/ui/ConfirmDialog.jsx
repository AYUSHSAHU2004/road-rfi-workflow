import Button from './Button.jsx';
import Modal from './Modal.jsx';

/**
 * Asks before doing something.
 * @param {{
 *   open: boolean,
 *   title: string,
 *   message: import('react').ReactNode,
 *   confirmLabel?: string,
 *   variant?: 'primary' | 'danger',
 *   loading?: boolean,
 *   onConfirm: () => void,
 *   onCancel: () => void,
 * }} props
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const footer = (
    <>
      <Button variant="secondary" onClick={onCancel} disabled={loading}>
        Cancel
      </Button>
      <Button variant={variant} onClick={onConfirm} loading={loading}>
        {confirmLabel}
      </Button>
    </>
  );
  return (
    <Modal open={open} title={title} onClose={onCancel} footer={footer}>
      <div className="text-sm text-slate-700">{message}</div>
    </Modal>
  );
}
