import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext.js';
import { ROLE_LABELS } from '../../lib/roles.js';
import PackageSwitcher from '../../packages/PackageSwitcher.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Icon from '../ui/Icon.jsx';
import { useToast } from '../ui/ToastContext.js';

export const APP_NAME = 'RFI Progress';

function LogoutButton() {
  const { logout } = useAuth();
  const toast = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = async () => {
    setIsLoading(true);
    try {
      await logout();
    } catch (error) {
      setIsLoading(false);
      toast.error(error.message);
    }
  };
  return (
    <Button variant="ghost" size="sm" onClick={handleClick} loading={isLoading}>
      <Icon name="logout" />
      <span className="sr-only sm:not-sr-only">Log out</span>
    </Button>
  );
}

/**
 * Bar above every page: menu button on small screens, package, user and logout.
 * @param {{ isMenuOpen: boolean, onMenu: () => void }} props
 */
export default function TopBar({ isMenuOpen, onMenu }) {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:px-8">
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={isMenuOpen}
        onClick={onMenu}
        className="rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
      >
        <Icon name="menu" />
      </button>
      <p className="hidden whitespace-nowrap font-semibold sm:block lg:hidden">{APP_NAME}</p>
      <div className="min-w-0 flex-1">
        <PackageSwitcher />
      </div>
      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <span className="truncate text-sm font-medium">{user.name}</span>
        <Badge tone="brand">{ROLE_LABELS[user.role]}</Badge>
      </div>
      <LogoutButton />
    </header>
  );
}
