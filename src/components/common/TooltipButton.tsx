import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface TooltipButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  shortcut?: string;
  variant?: 'default' | 'primary' | 'danger' | 'ghost';
  active?: boolean;
  icon?: ReactNode;
  showLabel?: boolean;
  tooltipAlign?: 'left' | 'center' | 'right';
}

export function TooltipButton({
  label,
  shortcut,
  variant = 'default',
  active = false,
  icon,
  showLabel = false,
  tooltipAlign = 'center',
  className = '',
  children,
  ...rest
}: TooltipButtonProps) {
  const ariaLabel = shortcut ? `${label} (${shortcut})` : label;

  const variantClasses: Record<NonNullable<TooltipButtonProps['variant']>, string> = {
    default: active
      ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
      : 'bg-[var(--surface-bg)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
    primary:
      'bg-[var(--accent-run)] text-white border-emerald-400/40 hover:bg-[var(--accent-run-hover)] hover:border-emerald-300/60 font-medium',
    danger:
      'bg-red-500/15 text-red-400 border-red-500/35 hover:bg-red-500/25 hover:border-red-400/50 hover:text-red-300',
    ghost:
      'bg-transparent text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] hover:border-[var(--border-subtle)]',
  };

  const alignClass =
    tooltipAlign === 'left'
      ? 'left-0'
      : tooltipAlign === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={`group/tip relative inline-flex items-center justify-center gap-1.5 h-[26px] px-2 rounded-[3px] text-[11px] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed select-none ${variantClasses[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {showLabel && <span>{label}</span>}
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150 delay-0 group-hover/tip:delay-700 absolute top-full mt-1.5 ${alignClass} z-[90] whitespace-nowrap px-2 py-0.5 rounded-[3px] bg-[var(--surface-elevated)] border border-[var(--border-strong)] text-[10px] font-medium text-[var(--text-primary)] shadow-lg`}
      >
        {label}
        {shortcut && (
          <span className="ml-1.5 font-mono text-[9px] text-[var(--text-muted)]">
            {shortcut}
          </span>
        )}
      </span>
    </button>
  );
}
