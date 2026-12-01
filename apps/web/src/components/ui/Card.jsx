import { useId } from 'react';

/**
 * Section of a page with a title.
 * @param {{
 *   title: string,
 *   actions?: import('react').ReactNode,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function Card({ title, actions, children }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-lg border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <h2 id={titleId} className="font-semibold">
          {title}
        </h2>
        {actions}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
