import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { apiFetch } from '../api/client.js';

/** Returns the label and colour for the state of the health query. */
function describeHealth({ isPending, isSuccess }) {
  if (isPending) return { label: 'checking', color: 'bg-status-notStarted' };
  if (isSuccess) return { label: 'ok', color: 'bg-status-approved' };
  return { label: 'down', color: 'bg-status-rejected' };
}

/** Placeholder home page: shows whether the API answers. */
export default function Home() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => apiFetch('/health') });
  const { label, color } = describeHealth(health);

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">RFI Progress</h1>
      <p role="status" className="mt-4 flex items-center gap-2 text-sm">
        <span aria-hidden="true" className={clsx('h-2.5 w-2.5 rounded-full', color)} />
        API: {label}
      </p>
    </main>
  );
}
