import { useState } from 'react';
import { rejectRfi } from '../../api/rfis.js';
import ActionDialog from './ActionDialog.jsx';
import TextField, { checkRequiredText } from './TextField.jsx';

/**
 * Rejects the RFI; the contractor fixes the work and resubmits.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function RejectDialog({ rfi, onClose, onRun }) {
  const [reason, setReason] = useState('');
  const [isChecked, setIsChecked] = useState(false);

  const handleSubmit = () => {
    setIsChecked(true);
    if (checkRequiredText(reason)) return undefined;
    return onRun(
      () => rejectRfi({ id: rfi.id, version: rfi.version, reason }),
      (result) => `${result.displayNo} rejected`,
    );
  };

  return (
    <ActionDialog
      title={`Reject ${rfi.displayNo}`}
      submitLabel="Reject"
      variant="danger"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <TextField
        label="Reason for the rejection"
        hint="The contractor sees it."
        required
        value={reason}
        onChange={setReason}
        error={isChecked ? checkRequiredText(reason) : undefined}
      />
    </ActionDialog>
  );
}
