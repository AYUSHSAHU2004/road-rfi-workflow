import { useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';

/** Asks the browser to warn before the page is closed or reloaded. */
function useBeforeUnload(isActive) {
  useEffect(() => {
    if (!isActive) return undefined;
    const handler = (event) => event.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isActive]);
}

/**
 * Asks before a page with unsaved changes is left.
 * @param {{ isDirty: boolean, mayLeave: () => boolean }} props mayLeave is true right after saving
 */
export default function UnsavedChanges({ isDirty, mayLeave }) {
  useBeforeUnload(isDirty);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !mayLeave() && currentLocation.pathname !== nextLocation.pathname,
  );

  return (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      title="Leave without saving?"
      message="Your changes are not saved. If you leave now, they are lost."
      confirmLabel="Leave"
      variant="danger"
      onConfirm={() => blocker.proceed()}
      onCancel={() => blocker.reset()}
    />
  );
}
