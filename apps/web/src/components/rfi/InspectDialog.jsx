import { useState } from 'react';
import { inspectRfi, uploadFiles } from '../../api/rfis.js';
import { findFileErrors } from '../../lib/files.js';
import FilePicker from '../files/FilePicker.jsx';
import { useToast } from '../ui/ToastContext.js';
import ActionDialog from './ActionDialog.jsx';
import TextField, { checkRequiredText } from './TextField.jsx';

/**
 * Records the site visit, with photos taken there.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function InspectDialog({ rfi, onClose, onRun }) {
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState([]);
  const [isChecked, setIsChecked] = useState(false);
  const toast = useToast();

  /** Inspects, then uploads; the inspection counts even if the upload fails. */
  const inspect = async () => {
    const result = await inspectRfi({ id: rfi.id, version: rfi.version, notes });
    if (files.length > 0) {
      try {
        await uploadFiles(rfi.id, files);
      } catch (err) {
        toast.error(`The photos were not uploaded: ${err.message}`);
      }
    }
    return result;
  };

  const handleSubmit = () => {
    setIsChecked(true);
    if (checkRequiredText(notes)) return undefined;
    return onRun(inspect, (result) => `${result.displayNo} inspected`);
  };

  return (
    <ActionDialog
      title={`Inspect ${rfi.displayNo}`}
      submitLabel="Save inspection"
      disabled={findFileErrors(files).length > 0}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <TextField
        label="Inspection notes"
        required
        value={notes}
        onChange={setNotes}
        error={isChecked ? checkRequiredText(notes) : undefined}
      />
      <FilePicker files={files} onChange={setFiles} />
    </ActionDialog>
  );
}
