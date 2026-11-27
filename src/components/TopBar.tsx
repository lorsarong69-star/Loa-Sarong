import { LogIn, LogOut, Upload } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WorkspaceTab } from '../types/tts';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  clipCount: number;
  videoCount: number;
  onImportTextClick: () => void;
  user: User | null;
  authLoading: boolean;
  signingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'video', label: 'Animate Video' },
  { id: 'voices', label: 'Khmer Voices' },
  { id: 'library', label: 'Audio Library' },
  { id: 'formats', label: 'Format Guide' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  clipCount,
  videoCount,
  onImportTextClick,
  user,
  authLoading,
  signingIn,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const userInitial = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Single text element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 rounded"
        >
          Samleng Studio
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 rounded ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>
                  {item.label}
                  {item.id === 'library' && clipCount > 0 ? ` (${clipCount})` : ''}
                  {item.id === 'video' && videoCount > 0 ? ` (${videoCount})` : ''}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Import & Account Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onImportTextClick}
            aria-label="Import Text"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Upload className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <span className="hidden sm:inline">Import Text</span>
          </button>

          {!authLoading &&
            (user ? (
              <div className="flex items-center gap-1.5 pl-1.5 pr-1 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || user.email || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-6 h-6 rounded-full bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center shrink-0"
                  >
                    {userInitial}
                  </span>
                )}
                <span className="hidden xl:inline text-xs font-medium text-slate-700 max-w-[120px] truncate px-1">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Mobile navigation strip (compact, under 15% mobile sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-between border-t border-slate-100 px-1 bg-white overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          const mobileLabel =
            item.id === 'video'
              ? 'Video'
              : item.id === 'voices'
                ? 'Voices'
                : item.id === 'library'
                  ? 'Library'
                  : item.id === 'formats'
                    ? 'Formats'
                    : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-h-[40px] px-1.5 py-2 text-[11px] font-medium text-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-blue-700 text-blue-700 font-semibold'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {mobileLabel}
              {item.id === 'library' && clipCount > 0 ? ` (${clipCount})` : ''}
              {item.id === 'video' && videoCount > 0 ? ` (${videoCount})` : ''}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
