import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  Menu,
  PlusCircle,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import type { ActiveView, OperationalNotification } from '../types/campus';

interface NavItem {
  id: ActiveView;
  label: string;
  Icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'report', label: 'Report Issue', Icon: PlusCircle },
  { id: 'issues', label: 'Issue Management', Icon: ClipboardList },
  { id: 'departments', label: 'Department Operations', Icon: Building2 },
  { id: 'analytics', label: 'Campus Analytics', Icon: BarChart3 },
  { id: 'intelligence', label: 'AI Intelligence', Icon: Cpu },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

interface AppShellProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onRefresh: () => void;
  refreshing: boolean;
  notifications: OperationalNotification[];
  onDismissNotification: (id: string) => void;
  onInspectIssueById?: (issueId: string) => void;
  children: ReactNode;
}

export function AppShell({
  activeView,
  onNavigate,
  onRefresh,
  refreshing,
  notifications,
  onDismissNotification,
  onInspectIssueById,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const timer = window.setTimeout(() => {
      mobileDrawerRef.current?.querySelector<HTMLElement>(focusableSelector)?.focus();
    }, 0);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        return;
      }
      if (e.key === 'Tab' && mobileDrawerRef.current) {
        const focusables = [
          ...mobileDrawerRef.current.querySelectorAll<HTMLElement>(focusableSelector),
        ];
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
      mobileTriggerRef.current?.focus();
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  const activeTitle = NAV_ITEMS.find((item) => item.id === activeView)?.label ?? 'Overview';
  const unreadNotifs = notifications.filter((n) => !n.read);

  return (
    <div className="min-h-screen campus-backdrop text-slate-900 flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 neo-btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
      >
        Skip to main content
      </a>
      <div className="sr-only" aria-live="polite">
        Active workspace section: {activeTitle}
      </div>
      {/* Desktop Floating Glass Sidebar */}
      <aside
        aria-label="CampusMind Navigation"
        className="hidden lg:flex lg:w-[264px] lg:shrink-0 p-4 pr-0"
      >
        <div className="glass-rail rounded-2xl w-full flex flex-col justify-between p-4 sticky top-4 h-[calc(100vh-2rem)]">
          <div className="space-y-6">
            <div className="px-2 pt-1">
              <div className="text-lg font-display font-bold tracking-tight text-slate-900">
                CampusMind
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Campus Operations Command
              </p>
            </div>

            <nav className="space-y-1" aria-label="Primary modules">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const isActive = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onNavigate(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                      isActive
                        ? 'neo-btn-primary text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="neo-inset rounded-xl p-3 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Open Demo Environment</p>
            <p className="leading-relaxed">
              Direct access enabled without login. Sample records are labeled separately from user submissions.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar & Slide Drawer */}
      <div className="lg:hidden sticky top-0 z-40 px-4 pt-3">
        <div className="glass-rail rounded-2xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              ref={mobileTriggerRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label="Open navigation menu"
              className="neo-btn p-2 rounded-xl text-slate-700 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="font-display font-bold text-base text-slate-900 whitespace-nowrap">
              CampusMind
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="neo-btn-primary px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            Report Issue
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/35 backdrop-blur-sm flex"
        >
          <div
            ref={mobileDrawerRef}
            className="glass-rail w-72 max-w-[85vw] h-full p-5 flex flex-col justify-between bg-white/95"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-lg text-slate-900">CampusMind</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="neo-btn p-2 rounded-xl text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <nav className="space-y-1" aria-label="Mobile modules">
                {NAV_ITEMS.map(({ id, label, Icon }) => {
                  const isActive = activeView === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onNavigate(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                        isActive
                          ? 'neo-btn-primary text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">CampusMind / {activeTitle}</p>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 truncate">
                {activeTitle}
              </h1>
            </div>

            <div ref={notifContainerRef} className="flex items-center gap-3 shrink-0 relative">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh workspace data"
                className="neo-btn inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-expanded={notifOpen}
                aria-label={`Operational notifications (${unreadNotifs.length} unread)`}
                className="neo-btn relative p-2.5 rounded-xl text-slate-700 cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadNotifs.length > 0 && (
                  <span className="ml-1 text-[11px] font-mono-data font-semibold text-indigo-700">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('report')}
                className="hidden lg:inline-flex neo-btn-primary items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Report Issue</span>
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Operational Notifications"
                  className="absolute right-0 top-12 z-40 w-80 sm:w-96 neo-surface rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Operational Alerts ({unreadNotifs.length} unread)
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">No notifications logged.</p>
                  ) : (
                    <ul className="space-y-2 max-h-72 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <li
                          key={n.id}
                          className={`rounded-xl p-2.5 text-xs border ${
                            n.read
                              ? 'bg-slate-50/70 border-slate-200/60 text-slate-500'
                              : 'bg-white border-indigo-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onInspectIssueById?.(n.issueId);
                              }}
                              className="font-semibold text-left hover:text-indigo-700 cursor-pointer"
                            >
                              {n.title}
                            </button>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => onDismissNotification(n.id)}
                                className="text-[11px] font-medium text-indigo-700 hover:underline shrink-0 cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 leading-relaxed">{n.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 sm:px-6 lg:px-8 py-4 pb-10 max-w-[1440px] w-full mx-auto focus:outline-none"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
