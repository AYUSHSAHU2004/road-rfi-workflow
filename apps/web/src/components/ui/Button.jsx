import { buttonClass } from './buttonClass.js';
import Spinner from './Spinner.jsx';

/**
 * Button; while loading it is disabled and shows a spinner.
 * @param {{
 *   variant?: 'primary' | 'secondary' | 'danger' | 'ghost',
 *   size?: 'sm' | 'md',
 *   loading?: boolean,
 * }} props
 */
export default function Button({
  variant,
  size,
  loading = false,
  disabled = false,
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, className })}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
