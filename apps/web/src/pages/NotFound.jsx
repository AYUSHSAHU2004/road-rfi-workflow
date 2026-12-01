import { Link } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState.jsx';

/** Shown for every unknown route. */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center p-6">
      <EmptyState
        icon="search"
        title="Page not found"
        text="This address does not match any page."
        action={
          <Link to="/" className="text-sm font-medium text-brand-700 underline">
            Go to home
          </Link>
        }
      />
    </main>
  );
}
