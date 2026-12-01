import Alert from './Alert.jsx';
import Button from './Button.jsx';

/**
 * Shows the message of an error. When somebody else was faster, it offers to load the latest.
 * @param {{ error: Error | null, onRefresh?: () => void }} props
 */
export default function ErrorBanner({ error, onRefresh }) {
  if (!error) return null;

  const canRefresh = error.code === 'STALE_RFI' && onRefresh;
  const action = canRefresh && (
    <Button variant="secondary" size="sm" onClick={onRefresh}>
      Refresh
    </Button>
  );
  return (
    <Alert kind="error" action={action}>
      {error.message}
    </Alert>
  );
}
