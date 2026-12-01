import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { ToastContext } from './ToastContext.js';

const VISIBLE_MS = 6000;

const KINDS = {
  success: { icon: 'check', className: 'border-status-approved text-status-approved' },
  error: { icon: 'alert', className: 'border-status-rejected text-status-rejected' },
  info: { icon: 'info', className: 'border-brand-600 text-brand-700' },
};

function Toast({ kind, message, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [onClose]);

  const { icon, className } = KINDS[kind];
  return (
    <li
      role={kind === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex items-start gap-3 rounded-md bg-white p-3 text-sm shadow-lg ring-1 ring-slate-200"
    >
      <span className={clsx('border-l-4 pl-2', className)}>
        <Icon name={icon} />
      </span>
      <span className="flex-1 text-slate-800">{message}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="text-slate-500">
        <Icon name="close" className="h-4 w-4" />
      </button>
    </li>
  );
}

/** Shows the toasts of useToast in the corner of the page. */
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const remove = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const api = useMemo(() => {
    const add = (kind) => (message) => {
      const id = nextId.current;
      nextId.current += 1;
      const onClose = () => remove(id);
      setToasts((current) => [...current, { id, kind, message, onClose }]);
    };
    return { success: add('success'), error: add('error'), info: add('info') };
  }, [remove]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ul className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] ml-auto flex max-w-sm flex-col gap-2">
        {toasts.map(({ id, ...toast }) => (
          <Toast key={id} {...toast} />
        ))}
      </ul>
    </ToastContext.Provider>
  );
}
