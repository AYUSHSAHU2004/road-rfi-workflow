import clsx from 'clsx';

/** Outlines on a 24 x 24 grid. */
const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  plus: 'M12 5v14M5 12h14',
  road: 'M8 4L4 20M16 4l4 16M12 5v3M12 11v3M12 17v3',
  inbox: 'M4 13l2-8h12l2 8v6H4v-6zM4 13h5l1 3h4l1-3h5',
  alert: 'M12 4l9 16H3l9-16zM12 10v4M12 17h.01',
  chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  users:
    'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 010 6M17 15c2 .5 4 2 4 5',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8',
  layers: 'M12 4l9 5-9 5-9-5 9-5zM3 14l9 5 9-5',
  history: 'M4 12a8 8 0 108-8 8 8 0 00-7 4M5 4v4h4M12 8v4l3 2',
  logout: 'M14 4H6v16h8M10 12h10M17 9l3 3-3 3',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  file: 'M7 3h7l4 4v14H7zM14 3v4h4',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  check: 'M5 12l5 5 9-10',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
};

/**
 * Decorative icon; the text next to it, or the label of its button, says what it means.
 * @param {{ name: keyof typeof PATHS, className?: string }} props
 */
export default function Icon({ name, className }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={clsx('h-5 w-5 shrink-0', className)}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
