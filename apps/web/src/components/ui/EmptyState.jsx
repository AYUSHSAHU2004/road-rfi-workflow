import Icon from './Icon.jsx';

/**
 * What to show where there is nothing yet.
 * @param {{
 *   icon?: string,
 *   title: string,
 *   text?: import('react').ReactNode,
 *   action?: import('react').ReactNode,
 * }} props
 */
export default function EmptyState({ icon = 'inbox', title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="rounded-full bg-slate-100 p-3 text-slate-500">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-semibold">{title}</h2>
      {text && <p className="mt-1 max-w-md text-sm text-slate-600">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
