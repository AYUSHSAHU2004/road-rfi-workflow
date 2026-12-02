import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { rfiKeys } from '../../api/hooks/useRfis.js';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import { useToast } from '../ui/ToastContext.js';
import ApproveDialog from './ApproveDialog.jsx';
import DecideDialog from './DecideDialog.jsx';
import InspectDialog from './InspectDialog.jsx';
import PartialApproveDialog from './PartialApproveDialog.jsx';
import RejectDialog from './RejectDialog.jsx';
import RevokeDialog from './RevokeDialog.jsx';
import RevokeResult from './RevokeResult.jsx';
import ScheduleDialog from './ScheduleDialog.jsx';
import SplitResult from './SplitResult.jsx';

/** The engineer's actions of allowedActions, in the order of their buttons. */
export const ENGINEER_ACTIONS = {
  schedule: { label: 'Schedule', Dialog: ScheduleDialog },
  inspect: { label: 'Inspect', Dialog: InspectDialog },
  approve: { label: 'Approve', Dialog: ApproveDialog },
  partialApprove: { label: 'Partly approve', Dialog: PartialApproveDialog },
  reject: { label: 'Reject', Dialog: RejectDialog, variant: 'danger' },
  revoke: { label: 'Revoke approval', Dialog: RevokeDialog, variant: 'danger' },
};

const DIALOGS = {
  ...Object.fromEntries(Object.entries(ENGINEER_ACTIONS).map(([key, { Dialog }]) => [key, Dialog])),
  decide: DecideDialog,
};

/**
 * True for an error that the dialog cannot fix: somebody else was faster (409), the RFI is not
 * the user's (403) or gone (404). The dialog closes and the page shows it.
 */
const isBlocking = (error) => [403, 404, 409].includes(error.status);

/**
 * Dialogs of the engineer's actions, shared by the queue and the RFI page.
 * @returns {{
 *   open: (action: string, rfi: object) => void,
 *   dialog: import('react').ReactNode,
 *   notices: import('react').ReactNode,
 * }} open takes a key of ENGINEER_ACTIONS or "decide". dialog and notices go into the page:
 *   notices shows a change that came too late, the revisions of a partial approval and what a
 *   revoke did
 */
export function useEngineerActions() {
  const [current, setCurrent] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  const refresh = () => queryClient.invalidateQueries({ queryKey: rfiKeys.all });
  const close = () => setCurrent(null);
  const open = (action, rfi) => {
    setBlocked(null);
    setOutcome(null);
    setCurrent({ action, rfi });
  };

  /** Sends the action. Errors the user can fix in the dialog are thrown back to it. */
  const run = async (request, describe) => {
    try {
      const result = await request();
      toast.success(describe(result));
      if (result.remainders || result.revoked) setOutcome(result);
      close();
    } catch (err) {
      if (!isBlocking(err)) throw err;
      setBlocked(err);
      close();
    }
    refresh();
  };

  const handleRefresh = () => {
    setBlocked(null);
    refresh();
  };

  const Dialog = current && DIALOGS[current.action];
  const dialog = Dialog && (
    <Dialog
      rfi={current.rfi}
      onClose={close}
      onRun={run}
      onChoose={(action) => open(action, current.rfi)}
    />
  );
  const notices = (
    <>
      <ErrorBanner error={blocked} onRefresh={handleRefresh} />
      {outcome?.remainders && <SplitResult result={outcome} />}
      {outcome?.revoked && <RevokeResult result={outcome} />}
    </>
  );
  return { open, dialog, notices };
}
