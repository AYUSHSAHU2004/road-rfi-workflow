import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import EmptyState from '../components/ui/EmptyState.jsx';
import { homePath } from '../routes.js';

/** Shown instead of a page that the user's role may not open. */
export default function Forbidden() {
  const { user } = useAuth();
  return (
    <EmptyState
      icon="lock"
      title="This page is not for your role"
      text="You are logged in, but this page belongs to another role. If you need it, ask an admin."
      action={
        <Link to={homePath(user.role)} className="text-sm font-medium text-brand-700 underline">
          Go to your start page
        </Link>
      }
    />
  );
}
