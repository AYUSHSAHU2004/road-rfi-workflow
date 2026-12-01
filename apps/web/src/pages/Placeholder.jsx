/** Stands in for a screen that a later phase builds. */
export default function Placeholder({ title }) {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-4 text-sm text-slate-600">This page is not built yet.</p>
    </main>
  );
}
