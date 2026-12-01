import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';

/** Stands in for a screen that a later phase builds. */
export default function Placeholder({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title="This page is not built yet" text="It comes in one of the next phases." />
    </>
  );
}
