import { Link } from 'react-router-dom';

/** Shown for every unknown route. */
export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-4 text-sm text-slate-600">This address does not match any page.</p>
      <Link to="/" className="mt-4 inline-block text-sm font-medium underline">
        Go to home
      </Link>
    </main>
  );
}
