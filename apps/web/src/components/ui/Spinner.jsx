import clsx from 'clsx';

/** Decorative spinner in the current text colour. */
export default function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  );
}
