import Spinner from './Spinner.jsx';

/** Covers the page while it is not yet known who is logged in. */
export default function FullPageLoader() {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center gap-3 text-slate-600"
    >
      <Spinner className="h-6 w-6" />
      Loading…
    </div>
  );
}
