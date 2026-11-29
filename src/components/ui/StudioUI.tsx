import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'gold' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface StudioButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-navy-700 hover:bg-navy-800 active:bg-navy-900 text-white border border-transparent shadow-[0_1px_2px_rgba(10,30,62,0.18)]',
  secondary:
    'bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 hover:text-navy-900 border border-slate-200/90 shadow-[0_1px_2px_rgba(15,44,89,0.03)]',
  gold:
    'bg-gold-50 hover:bg-gold-100 active:bg-gold-200/70 text-gold-800 border border-gold-200/90',
  ghost:
    'bg-transparent hover:bg-navy-50/70 text-slate-600 hover:text-navy-800 border border-transparent',
  danger:
    'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white border border-transparent',
};

const BUTTON_SIZE_STYLES: Record<ButtonSize, string> = {
  sm: 'min-h-[34px] px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'min-h-[40px] px-4 py-2 text-xs sm:text-sm gap-2 rounded-xl',
  lg: 'min-h-[44px] px-5 py-2.5 text-sm gap-2 rounded-xl',
};

export function StudioButton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: StudioButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-semibold transition-all whitespace-nowrap shrink-0 disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 ${
        BUTTON_VARIANT_STYLES[variant]
      } ${BUTTON_SIZE_STYLES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface SurfaceCardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const SURFACE_PADDING: Record<'none' | 'sm' | 'md' | 'lg', string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6 sm:p-8',
};

export function SurfaceCard({
  children,
  className = '',
  padding = 'none',
}: SurfaceCardProps) {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,44,89,0.04)] ${SURFACE_PADDING[padding]} ${className}`}
    >
      {children}
    </div>
  );
}

export type IconTone = 'navy' | 'gold' | 'teal' | 'rose' | 'slate';

const ICON_TONE_STYLES: Record<IconTone, string> = {
  navy: 'bg-navy-50 text-navy-700 border-navy-200/70',
  gold: 'bg-gold-50 text-gold-700 border-gold-200/90',
  teal: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
  slate: 'bg-slate-100 text-slate-600 border-slate-200/80',
};

const ICON_SIZE_STYLES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
};

export function IconBadge({
  tone = 'navy',
  size = 'md',
  className = '',
  children,
}: {
  tone?: IconTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center border shrink-0 ${ICON_TONE_STYLES[tone]} ${ICON_SIZE_STYLES[size]} ${className}`}
    >
      {children}
    </span>
  );
}

interface PageHeaderProps {
  title: string;
  subtitle: string;
  icon?: ReactNode;
  iconTone?: IconTone;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  iconTone = 'navy',
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/90">
      <div className="flex items-start gap-3.5 min-w-0">
        {icon && (
          <IconBadge tone={iconTone} size="md" className="mt-0.5">
            {icon}
          </IconBadge>
        )}
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-950">
            {title}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          {actions}
        </div>
      )}
    </div>
  );
}

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
}: {
  items: Array<SegmentedTabItem<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        fullWidth ? 'grid w-full' : 'inline-flex max-w-full overflow-x-auto'
      } items-center gap-1 p-1 bg-slate-100/90 border border-slate-200/70 rounded-xl`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}
    >
      {items.map((item) => {
        const isActive = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy-700 ${
              isActive
                ? 'bg-white text-navy-800 shadow-[0_1px_2px_rgba(15,44,89,0.08)]'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isActive ? 'text-gold-700' : 'text-slate-400'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function AlertBanner({
  tone,
  message,
  onDismiss,
  action,
}: {
  tone: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
  action?: ReactNode;
}) {
  const toneClasses = {
    error: 'bg-red-50/90 border-red-200 text-red-900',
    success: 'bg-emerald-50/90 border-emerald-200 text-emerald-900',
    info: 'bg-navy-50/80 border-navy-200/80 text-navy-900',
  }[tone];

  const Icon = tone === 'error' ? AlertCircle : tone === 'success' ? CheckCircle2 : Info;
  const iconColor =
    tone === 'error' ? 'text-red-600' : tone === 'success' ? 'text-emerald-600' : 'text-navy-700';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 px-4 py-3 border rounded-xl text-xs sm:text-sm ${toneClasses}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
        <div className="space-y-1.5 min-w-0 leading-relaxed">
          <p>{message}</p>
          {action}
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 opacity-70 hover:opacity-100 rounded-lg transition-opacity shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function StatStrip({
  items,
}: {
  items: Array<{ label: string; value: string | number; icon?: ReactNode }>;
}) {
  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,44,89,0.04)] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 overflow-hidden">
      {items.map((item) => (
        <div key={item.label} className="px-5 py-3.5 flex items-center gap-3.5">
          {item.icon && (
            <IconBadge tone="gold" size="sm">
              {item.icon}
            </IconBadge>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className="text-lg font-bold text-navy-950 font-mono tabular-nums mt-0.5 truncate">
              {item.value}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function IllustratedEmptyState({
  imageSrc,
  imageAlt,
  fallbackIcon,
  title,
  description,
  action,
}: {
  imageSrc: string;
  imageAlt: string;
  fallbackIcon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <SurfaceCard padding="lg" className="text-center">
      <div className="max-w-md mx-auto flex flex-col items-center space-y-4">
        {!imgFailed ? (
          <div className="w-60 sm:w-72 aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200/80 bg-canvas shadow-xs">
            <img
              src={imageSrc}
              alt={imageAlt}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <IconBadge tone="navy" size="lg">
            {fallbackIcon}
          </IconBadge>
        )}

        <div className="space-y-1.5">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-navy-950">
            {title}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>

        {action && <div className="pt-1">{action}</div>}
      </div>
    </SurfaceCard>
  );
}

export function StudioWaveMotif({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 16"
      fill="none"
      aria-hidden="true"
      className={`w-7 h-4 ${className}`}
    >
      <rect x="1" y="5" width="3" height="6" rx="1.5" fill="currentColor" opacity="0.55" />
      <rect x="6.5" y="2" width="3" height="12" rx="1.5" fill="currentColor" opacity="0.85" />
      <rect x="12" y="0.5" width="3.5" height="15" rx="1.75" fill="currentColor" />
      <rect x="18" y="3" width="3" height="10" rx="1.5" fill="currentColor" opacity="0.85" />
      <rect x="23.5" y="5.5" width="3" height="5" rx="1.5" fill="currentColor" opacity="0.55" />
    </svg>
  );
}
