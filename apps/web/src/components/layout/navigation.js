import { ROLES } from '@rfi/shared';

const STRIP = { to: '/strip', label: 'Strip view', icon: 'road' };
const STUCK = { to: '/stuck', label: 'Stuck stretches', icon: 'alert' };
const ALL_RFIS = { to: '/rfis', label: 'All RFIs', icon: 'list' };

const PM_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'chart' },
  STRIP,
  STUCK,
  { to: '/plans', label: 'Monthly plan', icon: 'calendar' },
  ALL_RFIS,
];

/** Sidebar items by role. */
export const NAV_ITEMS = {
  [ROLES.CONTRACTOR]: [
    { to: '/rfis', label: 'My RFIs', icon: 'list' },
    { to: '/rfis/new', label: 'New RFI', icon: 'plus' },
    STRIP,
  ],
  [ROLES.ENGINEER]: [
    { to: '/queue', label: 'Inspection queue', icon: 'inbox' },
    ALL_RFIS,
    STRIP,
    STUCK,
  ],
  [ROLES.PM]: PM_ITEMS,
  [ROLES.ADMIN]: [
    { to: '/admin/users', label: 'Users', icon: 'users' },
    { to: '/admin/packages', label: 'Packages', icon: 'box' },
    { to: '/admin/layers', label: 'Layers', icon: 'layers' },
    { to: '/admin/variants', label: 'Variants', icon: 'check' },
    { to: '/admin/audit', label: 'Audit log', icon: 'history' },
    ...PM_ITEMS,
  ],
};

/**
 * Finds the item a page belongs to: the one with the longest path the page is at or below.
 * @param {Array<{ to: string }>} items
 * @param {string} pathname
 */
export function findActiveItem(items, pathname) {
  return items
    .filter(({ to }) => pathname === to || pathname.startsWith(`${to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0];
}
