import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface LabFrameProps {
  index: string;
  title: string;
  testId: string;
  toolbar?: ReactNode;
  footer?: ReactNode;
  forceMotion?: boolean;
  className?: string;
  children: ReactNode;
}

export function LabFrame({
  index,
  title,
  testId,
  toolbar,
  footer,
  forceMotion = false,
  className,
  children,
}: LabFrameProps) {
  return (
    <section
      data-motion-lab
      data-testid={testId}
      data-force-motion={forceMotion ? 'true' : undefined}
      className={cn(
        'my-6 overflow-hidden rounded-lg border border-border bg-card text-foreground',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/35 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
            {index}
          </span>
          <span className="truncate text-xs font-semibold text-foreground">
            {title}
          </span>
        </div>
        {toolbar && (
          <div className="flex flex-wrap items-center gap-1.5">
            {toolbar}
          </div>
        )}
      </div>
      <div>{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/25 px-3 py-2 font-mono text-[11px] text-muted-foreground">
          {footer}
        </div>
      )}
    </section>
  );
}
