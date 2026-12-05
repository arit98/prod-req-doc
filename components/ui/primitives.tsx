import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

/**
 * Shared primitives.
 *
 * Every action in the app uses one of these so button geometry, focus rings
 * and hover states stay identical across the storefront, the studio and the
 * admin console.
 */

const BASE =
  'mono-label inline-flex items-center justify-center gap-2 px-4 py-2.5 transition-colors ' +
  'disabled:cursor-not-allowed disabled:opacity-40';

export const BTN_VARIANTS = {
  /** The one call-to-action colour — used sparingly, one per view. */
  primary: 'bg-signal text-ink hover:bg-signal-2',
  secondary: 'border border-line text-paper hover:border-paper/40',
  ghost: 'text-paper/65 hover:text-paper',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
  /** For controls sitting on a paper-white surface. */
  onPaper: 'bg-ink text-paper hover:bg-ink-3',
} as const;

export type BtnVariant = keyof typeof BTN_VARIANTS;

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: BtnVariant }) {
  return <button className={`${BASE} ${BTN_VARIANTS[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={`${BASE} ${BTN_VARIANTS[variant]} ${className}`} {...props} />;
}

/** Monospaced eyebrow used above headings and panel titles. */
export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mono-label text-paper/40 ${className}`}>{children}</div>;
}

/** Panel heading: hairline rule + mono label, no card chrome. */
export function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line px-4 py-3">
      <span className="mono-label text-paper/55">{children}</span>
      {aside ? <span className="mono-label text-paper/35">{aside}</span> : null}
    </div>
  );
}

/**
 * Placeholder for a list that legitimately has nothing in it — always states
 * what would appear here and offers the next action.
 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel reg-mark flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="mono-label text-paper/45">{title}</div>
      <p className="max-w-[46ch] text-sm leading-relaxed text-paper/55">{hint}</p>
      {action}
    </div>
  );
}
