import { ROLES } from '@rfi/shared';
import { matchPath } from 'react-router-dom';

const { CONTRACTOR, ENGINEER, PM, ADMIN } = ROLES;
const EVERYONE = [CONTRACTOR, ENGINEER, PM, ADMIN];

/** Who may open which page. A fixed path stands before a pattern that also matches it. */
export const ROUTE_ROLES = {
  '/rfis': EVERYONE,
  '/rfis/new': [CONTRACTOR],
  '/rfis/:id': EVERYONE,
  '/rfis/:id/edit': [CONTRACTOR],
  '/queue': [ENGINEER],
  '/dashboard': [PM, ADMIN],
  '/strip': EVERYONE,
  '/stuck': [ENGINEER, PM, ADMIN],
  '/plans': [PM, ADMIN],
  '/admin/users': [ADMIN],
  '/admin/packages': [ADMIN],
  '/admin/layers': [ADMIN],
  '/admin/variants': [ADMIN],
  '/admin/audit': [ADMIN],
};

const HOME_PATHS = {
  [CONTRACTOR]: '/rfis',
  [ENGINEER]: '/queue',
  [PM]: '/dashboard',
  [ADMIN]: '/admin/users',
};

/** Returns the first page of a role. */
export function homePath(role) {
  return HOME_PATHS[role];
}

/** True if the role may open the page at a path. */
export function canOpen(pathname, role) {
  const path = Object.keys(ROUTE_ROLES).find((pattern) => matchPath(pattern, pathname));
  return path !== undefined && ROUTE_ROLES[path].includes(role);
}
