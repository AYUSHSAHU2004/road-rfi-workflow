import Button from '../ui/Button.jsx';
import Modal from '../ui/Modal.jsx';
import RfiSummary from './RfiSummary.jsx';

/**
 * Lets the engineer choose the decision; each choice opens its own dialog.
 * @param {{ rfi: object, onClose: () => void, onChoose: (action: string) => void }} props
 */
export default function DecideDialog({ rfi, onClose, onChoose }) {
  const footer = (
    <>
      <Button variant="danger" onClick={() => onChoose('reject')}>
        Reject
      </Button>
      <Button variant="secondary" onClick={() => onChoose('partialApprove')}>
        Partly approve
      </Button>
      <Button onClick={() => onChoose('approve')}>Approve</Button>
    </>
  );
  return (
    <Modal open title={`Decide ${rfi.displayNo}`} onClose={onClose} footer={footer}>
      <RfiSummary rfi={rfi} />
    </Modal>
  );
}
