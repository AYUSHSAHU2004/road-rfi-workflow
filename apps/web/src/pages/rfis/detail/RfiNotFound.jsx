import ButtonLink from '../../../components/ui/ButtonLink.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';

/** Says that an RFI does not exist for this user, or why it cannot be loaded. */
export default function RfiNotFound({ error }) {
  const isMissing = [400, 404].includes(error.status);
  if (!isMissing) return <ErrorBanner error={error} />;
  return (
    <EmptyState
      icon="search"
      title="RFI not found"
      text="It does not exist, was deleted, or belongs to a package you cannot see."
      action={<ButtonLink to="/rfis">Go to the list</ButtonLink>}
    />
  );
}
