import clsx from 'clsx';
import { forwardRef } from 'react';

const CONTROL =
  'w-full rounded-md border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500';

/** Classes of a form control; a red border when it is marked invalid. */
const controlClass = (props, className) =>
  clsx(CONTROL, props['aria-invalid'] ? 'border-status-rejected' : 'border-slate-300', className);

/** Text input. Put it in a Field for label and error. */
export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={controlClass(props, clsx('h-10', className))} {...props} />;
});

/** Select; give it option elements. */
export const Select = forwardRef(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={controlClass(props, clsx('h-10', className))} {...props}>
      {children}
    </select>
  );
});

/** Text with several lines. */
export const Textarea = forwardRef(function Textarea({ className, rows = 4, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={controlClass(props, clsx('py-2', className))}
      {...props}
    />
  );
});
