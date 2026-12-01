import Button from './Button.jsx';
import EmptyState from './EmptyState.jsx';

/**
 * Covers the page when the app cannot start, for example without a connection.
 * @param {{ error: Error, onRetry: () => void }} props
 */
export default function FullPageError({ error, onRetry }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center p-6">
      <EmptyState
        icon="alert"
        title="The app could not start"
        text={error.message}
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    </main>
  );
}
