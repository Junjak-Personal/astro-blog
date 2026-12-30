import { cn } from '@/lib/utils';

export function labButtonClass(active = false): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors select-none touch-manipulation cursor-pointer sm:h-7 sm:px-2',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60',
    active
      ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : 'border-border bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground',
  );
}
