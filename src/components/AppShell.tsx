import { useEffect, useState, type ReactNode } from 'react';
import {
  BookAudio,
  BookMarked,
  ChevronRight,
  ClipboardList,
  FolderKanban,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WorkspaceTab } from '../types/tts';

interface AppShellProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onStartNewProduction: () => void;
  clipCount: number;
  voiceCount: number;
  meetingCount?: number;
  user: User | null;
  authLoading: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

interface NavGroup {
  label: string;
  items: Array<{
    id: WorkspaceTab;
    label: string;
    icon: typeof BookAudio;
    count?: number;
  }>;
}

const PAGE_META: Record<WorkspaceTab, { section: string; title: string }> = {
  audiobook: { section: 'Production', title: 'Audiobook & Podcast' },
  studio: { section: 'Production', title: 'Voice Studio' },
  meeting: { section: 'Production', title: 'Meeting Report' },
  library: { section: 'Assets', title: 'Audio Library' },
  voices: { section: 'Assets', title: 'Voice Catalog' },
  formats: { section: 'Reference', title: 'Format Guide' },
  books: { section: 'Production', title: 'Storybooks' },
  animation: { section: 'Production', title: 'Animation' },
};

export function AppShell({
  activeTab,
  onSelectTab,
  onStartNewProduction,
  clipCount,
  voiceCount,
  meetingCount = 0,
  user,
  authLoading,
  signingIn,
  onSignIn,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  const navGroups: NavGroup[] = [
    {
      label: 'Production',
      items: [
        { id: 'audiobook', label: 'Audiobook & Podcast', icon: BookAudio },
        { id: 'studio', label: 'Voice Studio', icon: Mic },
        {
          id: 'meeting',
          label: 'Meeting Report',
          icon: ClipboardList,
          count: meetingCount > 0 ? meetingCount : undefined,
        },
      ],
    },
    {
      label: 'Assets & Reference',
      items: [
        { id: 'library', label: 'Audio Library', icon: FolderKanban, count: clipCount },
        { id: 'voices', label: 'Voice Catalog', icon: Users, count: voiceCount },
        { id: 'formats', label: 'Format Guide', icon: BookMarked },
      ],
    },
  ];

  const activeMeta = PAGE_META[activeTab] ?? PAGE_META.audiobook;
  const userInitial = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();

  const handleNavigate = (tab: WorkspaceTab) => {
    onSelectTab(tab);
    setMobileNavOpen(false);
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col h-full bg-white">
      {/* Brand Header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('audiobook')}
          className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <img
            src="/logo-mark.png"
            alt="Samleng Studio logo"
            className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200/80 shadow-xs"
          />
          <span className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Samleng Studio
          </span>
        </button>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label={isDrawer ? 'Mobile navigation' : 'Primary navigation'}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-400">
              {group.label}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isActive
                          ? 'bg-blue-50 text-blue-800 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`text-xs font-mono tabular-nums shrink-0 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-slate-200 shrink-0">
        {!authLoading &&
          (user ? (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || user.email || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center shrink-0"
                  >
                    {userInitial}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {user.displayName || 'Signed in'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {user.email || 'Cloud synced'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200/80 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span>{signingIn ? 'Signing in...' : 'Sign in for Cloud Sync'}</span>
            </button>
          ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block print:hidden w-60 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl border-r border-slate-200 bg-white">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Contextual Header */}
        <header className="print:hidden sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 -ml-2 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <button
                type="button"
                onClick={() => onSelectTab('audiobook')}
                className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-900 font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <img
                  src="/logo-mark.png"
                  alt=""
                  aria-hidden="true"
                  className="lg:hidden w-6 h-6 rounded-md object-cover shrink-0 border border-slate-200/80"
                />
                <span>Samleng Studio</span>
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
                {activeMeta.section}
              </span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-slate-900 truncate">
                {activeMeta.title}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab !== 'audiobook' && activeTab !== 'studio' && activeTab !== 'meeting' && (
              <button
                type="button"
                onClick={onStartNewProduction}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">New Production</span>
                <span className="sm:hidden">Create</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
