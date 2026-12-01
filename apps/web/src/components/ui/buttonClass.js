import clsx from 'clsx';

const VARIANTS = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  danger: 'bg-status-rejected text-white hover:bg-red-700',
  ghost: 'text-slate-700 hover:bg-slate-100',
};

const SIZES = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm' };

/**
 * Classes of buttons and of links that look like one.
 * @param {{ variant?: keyof typeof VARIANTS, size?: keyof typeof SIZES, className?: string }} look
 */
export function buttonClass({ variant = 'primary', size = 'md', className }) {
  return clsx(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}
