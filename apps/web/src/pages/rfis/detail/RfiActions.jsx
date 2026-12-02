import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { rfiKeys, useRfiMutation } from '../../../api/hooks/useRfis.js';
import { deleteDraft, resubmitRfi, submitRfi } from '../../../api/rfis.js';
import Button from '../../../components/ui/Button.jsx';
import ButtonLink from '../../../components/ui/ButtonLink.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import {
  ENGINEER_ACTIONS,
  useEngineerActions,
} from '../../../components/rfi/useEngineerActions.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';
import { isStretchError } from '../form/formErrors.js';
import StretchRefusal from '../form/StretchRefusal.jsx';

/** Deletes the draft after asking. */
function DeleteButton({ rfi, onError }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();

  const handleConfirm = async () => {
    onError(null);
    setIsLoading(true);
    try {
      await deleteDraft(rfi.id);
      toast.success(`${rfi.displayNo} deleted`);
      navigate('/rfis', { replace: true });
      // Only the lists: the page of the deleted RFI must not ask for it again.
      queryClient.invalidateQueries({ queryKey: rfiKeys.lists });
    } catch (err) {
      setIsLoading(false);
      setIsOpen(false);
      onError(err);
    }
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        Delete
      </Button>
      <ConfirmDialog
        open={isOpen}
        title="Delete draft"
        message={`${rfi.displayNo} and its attachments will be deleted for good.`}
        confirmLabel="Delete"
        variant="danger"
        loading={isLoading}
        onConfirm={handleConfirm}
        onCancel={() => setIsOpen(false)}
      />
    </>
  );
}

function SubmitButton({ rfi, onError }) {
  const toast = useToast();
  const submit = useRfiMutation({
    mutationFn: submitRfi,
    onSuccess: (result) => toast.success(`Submitted as ${result.displayNo}`),
    onError,
  });

  const handleClick = () => {
    onError(null);
    submit.mutate(rfi.id);
  };
  return (
    <Button loading={submit.isPending} onClick={handleClick}>
      Submit
    </Button>
  );
}

/** Creates the next revision and opens it for editing. */
function ResubmitButton({ rfi, onError }) {
  const navigate = useNavigate();
  const toast = useToast();
  const resubmit = useRfiMutation({
    mutationFn: resubmitRfi,
    onSuccess: (draft) => {
      toast.success(`${draft.displayNo} created`);
      navigate(`/rfis/${draft.id}/edit`);
    },
    onError,
  });

  const handleClick = () => {
    onError(null);
    resubmit.mutate(rfi);
  };
  return (
    <Button loading={resubmit.isPending} onClick={handleClick}>
      Resubmit
    </Button>
  );
}

/** Contractor buttons by action of the API, in the order they are shown. */
const ACTIONS = {
  submit: SubmitButton,
  resubmit: ResubmitButton,
  edit: ({ rfi }) => (
    <ButtonLink variant="secondary" to={`/rfis/${rfi.id}/edit`}>
      Edit
    </ButtonLink>
  ),
  delete: DeleteButton,
};

/**
 * Buttons for what the user can do with the RFI now, and the error if it did not work.
 * @param {{ rfi: object, onRefresh: () => void }} props
 */
export default function RfiActions({ rfi, onRefresh }) {
  const [error, setError] = useState(null);
  const engineer = useEngineerActions();
  const isAllowed = (action) => rfi.allowedActions.includes(action);
  const actions = Object.keys(ACTIONS).filter(isAllowed);
  const engineerActions = Object.keys(ENGINEER_ACTIONS).filter(isAllowed);
  const range = { from: rfi.chFrom, to: rfi.chTo };

  const handleRefresh = () => {
    setError(null);
    onRefresh();
  };

  return (
    <div className="mb-6 space-y-4 empty:hidden">
      {actions.length + engineerActions.length > 0 && (
        <div role="group" aria-label="Actions" className="flex flex-wrap gap-3">
          {actions.map((action) => {
            const Action = ACTIONS[action];
            return <Action key={action} rfi={rfi} onError={setError} />;
          })}
          {engineerActions.map((action) => {
            const { label, variant } = ENGINEER_ACTIONS[action];
            return (
              <Button key={action} variant={variant} onClick={() => engineer.open(action, rfi)}>
                {label}
              </Button>
            );
          })}
        </div>
      )}
      {engineer.notices}
      {engineer.dialog}
      {isStretchError(error) ? (
        <StretchRefusal error={error} range={range} />
      ) : (
        <ErrorBanner error={error} onRefresh={handleRefresh} />
      )}
    </div>
  );
}
