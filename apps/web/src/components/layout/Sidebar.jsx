import clsx from 'clsx';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.js';
import { usePackage } from '../../packages/PackageContext.js';
import Icon from '../ui/Icon.jsx';
import { findActiveItem, NAV_ITEMS } from './navigation.js';

/**
 * Main navigation of the user's role. Its links keep the selected package.
 * @param {{ onNavigate?: () => void }} props
 */
export default function Sidebar({ onNavigate }) {
  const { user } = useAuth();
  const { selected } = usePackage();
  const { pathname } = useLocation();
  const items = NAV_ITEMS[user.role];
  const active = findActiveItem(items, pathname);
  const search = selected ? `?pkg=${encodeURIComponent(selected.code)}` : '';

  return (
    <nav aria-label="Main" className="flex flex-col gap-1 p-3">
      {items.map((item) => (
        <Link
          key={item.to}
          to={{ pathname: item.to, search }}
          onClick={onNavigate}
          aria-current={item === active ? 'page' : undefined}
          className={clsx(
            'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium',
            item === active
              ? 'bg-brand-700 text-white'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white',
          )}
        >
          <Icon name={item.icon} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
