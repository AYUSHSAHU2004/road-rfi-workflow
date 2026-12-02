import { useState } from 'react';
import { approveRfi } from '../../api/rfis.js';
import ActionDialog from './ActionDialog.jsx';
import RfiSummary from './RfiSummary.jsx';
import TextField from './TextField.jsx';

/**
 * Approves the whole stretch; from then on it counts as progress.
 * @param {{ rfi: object, onClose: () => void, onRun: Function }} props
 */
export default function ApproveDialog({ rfi, onClose, onRun }) {
  const [remarks, setRemarks] = useState('');
  const handleSubmit = () =>
    onRun(
      () => approveRfi({ id: rfi.id, version: rfi.version, remarks }),
      (result) => `${result.displayNo} approved`,
    );

  return (
    <ActionDialog
      title={`Approve ${rfi.displayNo}`}
      submitLabel="Approve"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <RfiSummary rfi={rfi} />
      <p className="text-sm text-slate-700">
        The whole stretch counts as done for {rfi.layer.code} from now on.
      </p>
      <TextField label="Remarks" value={remarks} onChange={setRemarks} />
    </ActionDialog>
  );
}
