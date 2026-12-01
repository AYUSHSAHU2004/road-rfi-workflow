import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.js';
import { ROLE_LABELS } from '../../lib/roles.js';
import PackageProvider from '../../packages/PackageProvider.jsx';
import Badge from '../ui/Badge.jsx';
import Icon from '../ui/Icon.jsx';
import Sidebar from './Sidebar.jsx';
import TopBar, { APP_NAME } from './TopBar.jsx';

function AppName() {
  return (
    <p className="flex h-16 items-center gap-2 px-6 text-lg font-semibold text-white">
      <Icon name="road" />
      {APP_NAME}
    </p>
  );
}

/** Navigation that slides over the page on small screens. Esc and the backdrop close it. */
function MobileMenu({ onClose }) {
  const { user } = useAuth();

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="absolute inset-y-0 left-0 w-64 overflow-y-auto bg-slate-900 shadow-xl">
        <div className="flex items-center justify-between">
          <AppName />
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className="mr-3 rounded p-2 text-slate-300 hover:bg-slate-800"
          >
            <Icon name="close" />
          </button>
        </div>
        <p className="flex flex-wrap items-center gap-2 px-6 py-2 text-sm text-slate-300">
          {user.name}
          <Badge tone="inverse">{ROLE_LABELS[user.role]}</Badge>
        </p>
        <Sidebar onNavigate={onClose} />
      </div>
    </div>
  );
}

/** Sidebar and top bar around every page of a logged-in user. */
export default function AppLayout() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  return (
    <PackageProvider>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto bg-slate-900 lg:block">
        <AppName />
        <Sidebar />
      </aside>
      {isMenuOpen && <MobileMenu onClose={() => setIsMenuOpen(false)} />}
      <div className="lg:pl-64">
        <TopBar isMenuOpen={isMenuOpen} onMenu={() => setIsMenuOpen(true)} />
        <main id="content" tabIndex={-1} className="mx-auto max-w-7xl p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </PackageProvider>
  );
}
