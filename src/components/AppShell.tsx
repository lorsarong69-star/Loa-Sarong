import { useEffect, useState, type ReactNode } from 'react';
import {
  BookAudio,
  BookMarked,
  ChevronRight,
  Coins,
  Crown,
  FolderKanban,
  LogOut,
  Menu,
  Mic,
  Music2,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WorkspaceTab } from '../types/tts';
import { GoogleSignInButton } from './GoogleSignInButton';
import { StudioButton, StudioWaveMotif } from './ui/StudioUI';

interface AppShellProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onStartNewProduction: () => void;
  clipCount: number;
  voiceCount: number;
  songCount?: number;
  planLabel?: string;
  creditsBalance?: number;
  creditsLabel?: string;
  billingActionLabel?: string;
  isOwnerAdmin?: boolean;
  pendingPaymentsCount?: number;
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
  audiobook: { section: 'Create', title: 'Audiobook & Podcast' },
  studio: { section: 'Create', title: 'Voice Studio' },
  song: { section: 'Create', title: 'Song Studio' },
  library: { section: 'Manage', title: 'Audio Library' },
  voices: { section: 'Manage', title: 'Voice Catalog' },
  billing: { section: 'Manage', title: 'Plans & Billing' },
  formats: { section: 'Resources', title: 'Format Guide' },
  books: { section: 'Create', title: 'Storybooks' },
  animation: { section: 'Create', title: 'Animation' },
};

export function AppShell({
  activeTab,
  onSelectTab,
  onStartNewProduction,
  clipCount,
  voiceCount,
  songCount = 0,
  planLabel = 'Starter',
  creditsBalance = 15,
  creditsLabel,
  billingActionLabel = 'Upgrade',
  isOwnerAdmin = false,
  pendingPaymentsCount = 0,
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
      label: 'Create',
      items: [
        { id: 'audiobook', label: 'Audiobook & Podcast', icon: BookAudio },
        { id: 'studio', label: 'Voice Studio', icon: Mic },
        {
          id: 'song',
          label: 'Song Studio',
          icon: Music2,
          count: songCount > 0 ? songCount : undefined,
        },
      ],
    },
    {
      label: 'Manage',
      items: [
        { id: 'library', label: 'Audio Library', icon: FolderKanban, count: clipCount },
        { id: 'voices', label: 'Voice Catalog', icon: Users, count: voiceCount },
        {
          id: 'billing',
          label: 'Plans & Billing',
          icon: Crown,
          count: pendingPaymentsCount > 0 ? pendingPaymentsCount : undefined,
        },
      ],
    },
    {
      label: 'Resources',
      items: [{ id: 'formats', label: 'Format Guide', icon: BookMarked }],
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
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/90 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('audiobook')}
          className="flex items-center gap-2.5 text-left rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700"
        >
          <img
            src="/logo-mark.png"
            alt="Samleng Studio logo"
            className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200/80 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-[15px] font-bold tracking-tight text-navy-950 whitespace-nowrap leading-tight">
              Samleng Studio
            </div>
            <div className="text-[11px] font-medium text-gold-700 whitespace-nowrap">
              Audio &amp; Voice Suite
            </div>
          </div>
        </button>

        {isDrawer ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-navy-900 hover:bg-navy-50 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <StudioWaveMotif className="text-gold-500/80 shrink-0" />
        )}
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label={isDrawer ? 'Mobile navigation' : 'Primary navigation'}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </div>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-sm transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 ${
                        isActive
                          ? 'bg-navy-50 text-navy-800 font-semibold shadow-[inset_0_0_0_1px_rgba(20,59,115,0.12)]'
                          : 'text-slate-600 hover:text-navy-900 hover:bg-slate-100/80 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? 'bg-navy-700 text-white shadow-xs'
                              : 'bg-slate-100/90 text-slate-500'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span
                          className={`text-xs font-mono tabular-nums shrink-0 ${
                            isActive ? 'text-gold-700 font-semibold' : 'text-slate-400'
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

      {/* Plan & Credits Quick Summary + Account Footer */}
      <div className="p-3 border-t border-slate-200/90 space-y-2.5 shrink-0">
        {user && (
          <button
            type="button"
            onClick={() => handleNavigate('billing')}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
              activeTab === 'billing'
                ? 'bg-navy-50 border-navy-200 text-navy-900'
                : isOwnerAdmin
                  ? 'bg-navy-50/80 hover:bg-navy-50 border-navy-200/80 text-navy-950'
                  : 'bg-gold-50/70 hover:bg-gold-50 border-gold-200/80 text-navy-950'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {isOwnerAdmin ? (
                <Crown className="w-4 h-4 text-gold-700 shrink-0" aria-hidden="true" />
              ) : (
                <Coins className="w-4 h-4 text-gold-700 shrink-0" aria-hidden="true" />
              )}
              <span className="min-w-0">
                <span
                  className={`block text-[11px] font-semibold uppercase tracking-wider truncate ${
                    isOwnerAdmin ? 'text-navy-700' : 'text-gold-800'
                  }`}
                >
                  {planLabel}
                </span>
                <span className="block text-xs font-bold font-mono tabular-nums text-navy-950 truncate">
                  {creditsLabel ?? `${creditsBalance} credits`}
                </span>
              </span>
            </span>
            <span className="text-[11px] font-semibold text-navy-700 shrink-0">
              {billingActionLabel}
            </span>
          </button>
        )}

        {!authLoading &&
          (user ? (
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-canvas border border-slate-200/80">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || user.email || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full bg-navy-700 text-white text-xs font-bold inline-flex items-center justify-center shrink-0"
                  >
                    {userInitial}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-navy-950 truncate">
                    {user.displayName || 'Studio Member'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {user.email || 'Signed in'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="p-1.5 text-slate-500 hover:text-navy-900 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={signingIn}
              label={signingIn ? 'Signing in...' : 'Sign in with Google'}
              fullWidth
            />
          ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block print:hidden w-64 shrink-0 border-r border-slate-200/90 bg-white sticky top-0 h-screen">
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
            className="fixed inset-0 bg-navy-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-68 max-w-[84vw] h-full shadow-2xl border-r border-slate-200 bg-white">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Contextual Header */}
        <header className="print:hidden sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200/90 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 -ml-2 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-navy-900 hover:bg-navy-50 transition-colors shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <button
                type="button"
                onClick={() => onSelectTab('audiobook')}
                className="inline-flex items-center gap-2 text-slate-500 hover:text-navy-800 font-medium whitespace-nowrap shrink-0 transition-colors"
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
              <span className="font-semibold text-navy-950 truncate">
                {activeMeta.title}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab !== 'audiobook' &&
              activeTab !== 'studio' &&
              activeTab !== 'song' && (
              <StudioButton variant="primary" size="sm" onClick={onStartNewProduction}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">New Production</span>
                <span className="sm:hidden">Create</span>
              </StudioButton>
            )}
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
