import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Keeps Tab inside the element: after the last control comes the first one, and back. */
function trapFocus(event, element) {
  const controls = [...element.querySelectorAll(FOCUSABLE)];
  const first = controls[0];
  const last = controls.at(-1);
  const isLeaving = document.activeElement === (event.shiftKey ? first : last);
  if (isLeaving || !element.contains(document.activeElement)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

/** Focuses the first control of the dialog, and afterwards what had the focus before. */
function useDialogFocus(ref) {
  useEffect(() => {
    const previous = document.activeElement;
    const body = ref.current.querySelector('[data-modal-body]');
    (body.querySelector(FOCUSABLE) ?? ref.current).focus();
    return () => previous?.focus?.();
  }, [ref]);
}

function Dialog({ title, onClose, footer, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useDialogFocus(ref);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
    if (event.key === 'Tab') trapFocus(event, ref.current);
  };
  const handleBackdrop = (event) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
      onMouseDown={handleBackdrop}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="flex max-h-full w-full max-w-lg flex-col rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <Icon name="close" />
          </button>
        </div>
        <div data-modal-body className="overflow-y-auto px-5 py-4">
          {children}
        </div>
        {footer && (
          <div className="flex justify-end gap-3 border-t border-slate-200 px-5 py-4">{footer}</div>
        )}
      </div>
    </div>
  );
}

/**
 * Dialog above the page. Esc, the backdrop and the close button call onClose.
 * @param {{
 *   open: boolean,
 *   title: string,
 *   onClose: () => void,
 *   footer?: import('react').ReactNode,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function Modal({ open, ...props }) {
  return open ? createPortal(<Dialog {...props} />, document.body) : null;
}
