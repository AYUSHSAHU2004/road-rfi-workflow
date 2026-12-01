import clsx from 'clsx';
import Icon from './Icon.jsx';

const KINDS = {
  error: { icon: 'alert', className: 'border-red-200 bg-red-50 text-red-900' },
  warning: { icon: 'alert', className: 'border-amber-200 bg-amber-50 text-amber-900' },
  success: { icon: 'check', className: 'border-green-200 bg-green-50 text-green-900' },
  info: { icon: 'info', className: 'border-blue-200 bg-blue-50 text-blue-900' },
};

/**
 * Message inside the page.
 * @param {{
 *   kind?: keyof typeof KINDS,
 *   title?: string,
 *   action?: import('react').ReactNode,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function Alert({ kind = 'info', title, action, children }) {
  const { icon, className } = KINDS[kind];
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={clsx('flex items-start gap-3 rounded-md border px-4 py-3 text-sm', className)}
    >
      <Icon name={icon} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className="break-words">{children}</div>
      </div>
      {action}
    </div>
  );
}
