'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import {
  BookOpen,
  FolderOpen,
  History,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Scissors,
  Video,
  X,
} from 'lucide-react';
import './clipper-sidebar.css';

const destinations = [
  { title: 'Home', href: '/', icon: Home },
  { title: 'Projects', href: '/projects', icon: FolderOpen },
  { title: 'Library', href: '/library', icon: LayoutTemplate },
  { title: 'Activity', href: '/jobs', icon: History },
  { title: 'Documentation', href: '/docs', icon: BookOpen },
] as const;

const libraryRoutes = ['/assets', '/templates', '/components', '/styles', '/brands'];

export function AppSidebar({
  userLabel,
  onSignOut,
  busy,
  localMode = false,
}: {
  userLabel: string;
  onSignOut: () => void;
  busy: boolean;
  localMode?: boolean;
}) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => {
    if (drawer.current?.open) drawer.current.close();
  };
  const items = (
    <>
      <nav
        aria-label="Workspace"
        className={localMode ? 'clipper-sidebar-nav' : 'flex-1 space-y-1 p-3'}
      >
        {destinations.map((destination) => {
          const {
            title,
            href,
            icon: Icon,
          } = localMode && destination.href === '/'
            ? { ...destination, title: 'Clips', href: '/shorts', icon: Scissors }
            : destination;
          const active =
            pathname === href ||
            (href === '/projects' && pathname.startsWith('/designer/')) ||
            (href === '/library' && libraryRoutes.includes(pathname));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              onClick={close}
              className={
                localMode
                  ? 'clipper-sidebar-link'
                  : 'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ' +
                    (active
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent')
              }
            >
              <Icon aria-hidden="true" size={18} />
              {title}
            </Link>
          );
        })}
      </nav>
      {!localMode && (
        <div className="space-y-2 border-t border-border p-4">
          <p className="truncate text-sm text-muted-foreground" title={userLabel}>
            {userLabel}
          </p>
          <button
            type="button"
            className="edit-button"
            onClick={() => {
              close();
              onSignOut();
            }}
            disabled={busy}
          >
            <LogOut aria-hidden="true" size={16} /> Sign out
          </button>
        </div>
      )}
    </>
  );
  return (
    <>
      <aside
        className={
          localMode
            ? 'clipper-sidebar hidden shrink-0 flex-col overflow-y-auto md:flex'
            : 'hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-border bg-card md:flex'
        }
      >
        <Link
          href="/"
          className={
            localMode
              ? 'clipper-sidebar-brand'
              : 'flex items-center gap-2 border-b border-border p-5 font-semibold'
          }
        >
          {localMode ? (
            <span className="clipper-brand-icon">
              <Scissors aria-hidden="true" size={18} />
            </span>
          ) : (
            <Video aria-hidden="true" size={18} />
          )}{' '}
          Video Wizard
        </Link>
        {items}
        {localMode && <div className="clipper-sidebar-footer">Local workspace</div>}
      </aside>
      <div
        className={
          localMode
            ? 'clipper-mobile-bar flex shrink-0 items-center gap-3 px-4 py-2 md:hidden'
            : 'flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-2 md:hidden'
        }
      >
        <button
          type="button"
          className="edit-button"
          onClick={() => drawer.current?.showModal()}
          aria-label="Open navigation"
        >
          <Menu aria-hidden="true" size={20} />
        </button>
        <Link href="/" className="font-semibold">
          Video Wizard
        </Link>
      </div>
      <dialog
        ref={drawer}
        aria-label="Navigation"
        className={
          'fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-64 max-w-[85vw] border-r border-border bg-card text-card-foreground backdrop:bg-black/60 md:hidden' +
          (localMode ? ' clipper-sidebar-drawer' : '')
        }
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="flex min-h-full flex-col">
          <div className="flex justify-end border-b border-border p-3">
            <button
              type="button"
              className="edit-button"
              onClick={close}
              aria-label="Close navigation"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>
          {items}
        </div>
      </dialog>
    </>
  );
}
