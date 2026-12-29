import type { ScaleSwatch } from './colorEngine';
import { Check, Copy } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  exportScaleAsCss,
  exportScaleAsJson,
  exportScaleAsTailwindV4,
} from './colorEngine';
import { copyToClipboard, makeDistinctAnnouncement } from './copyUtils';

type ExportFormat = 'css' | 'tailwind' | 'json';

type TokenExporterProps = {
  swatches: ScaleSwatch[];
  tokenName: string;
  onTokenNameChange: (value: string) => void;
};

type CommandEventLike = Event & {
  command?: string;
  source?: Element | null;
};

const FORMAT_TABS: readonly { id: ExportFormat; label: string }[] = [
  { id: 'css', label: 'CSS' },
  { id: 'tailwind', label: 'Tailwind v4' },
  { id: 'json', label: 'JSON' },
] as const;

export function TokenExporter({
  swatches,
  tokenName,
  onTokenNameChange,
}: TokenExporterProps) {
  const [format, setFormat] = useState<ExportFormat>('css');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [statusMessage, setStatusMessage] = useState('');

  const codeId = useId();
  const prefixId = useId();
  const codeRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const output = useMemo(() => {
    switch (format) {
      case 'css':
        return exportScaleAsCss(swatches, tokenName);
      case 'tailwind':
        return exportScaleAsTailwindV4(swatches, tokenName);
      case 'json':
        return exportScaleAsJson(swatches, tokenName);
    }
  }, [swatches, tokenName, format]);

  const executeCopy = useCallback(async () => {
    const text = codeRef.current?.textContent?.trim() || output;
    if (timerRef.current !== null)
      window.clearTimeout(timerRef.current);

    const ok = await copyToClipboard(text);
    setCopyState(ok ? 'copied' : 'failed');
    setStatusMessage(makeDistinctAnnouncement(ok ? 'Copied' : 'Copy failed'));

    timerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      setStatusMessage('');
    }, 1800);
  }, [output]);

  // Listen to native Invoker Commands (`command="--copy"`) when supported; fallback click listener otherwise.
  useEffect(() => {
    const supportsCommandEvent = typeof window !== 'undefined' && 'CommandEvent' in window;

    if (supportsCommandEvent) {
      const onCommand = (rawEvent: Event) => {
        const event = rawEvent as CommandEventLike;
        if (event.command === '--copy' && event.target instanceof HTMLElement && event.target.id === codeId) {
          void executeCopy();
        }
      };
      document.addEventListener('command', onCommand, true);
      return () => document.removeEventListener('command', onCommand, true);
    }

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element))
        return;
      const button = event.target.closest('button[command="--copy"]');
      if (button?.getAttribute('commandfor') === codeId) {
        void executeCopy();
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [codeId, executeCopy]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null)
        window.clearTimeout(timerRef.current);
    };
  }, []);

  const invokerAttrs: Record<string, string> = {
    command: '--copy',
    commandfor: codeId,
  };

  return (
    <section
      aria-label="Export color tokens"
      data-testid="token-exporter"
      className="flex min-w-0 max-w-full flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          토큰 내보내기
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={prefixId} className="sr-only">
            Token prefix
          </label>
          <input
            id={prefixId}
            type="text"
            value={tokenName}
            onChange={(e) => onTokenNameChange(e.currentTarget.value)}
            placeholder="brand"
            aria-label="Token prefix"
            data-testid="token-prefix-input"
            className="h-10 w-28 rounded-md border border-border bg-background px-2 font-mono text-base text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:h-8 sm:w-24 sm:text-xs"
          />

          <div
            role="tablist"
            aria-label="Export format"
            className="inline-flex min-h-[40px] items-center rounded-md border border-border bg-muted/50 p-0.5 sm:h-8 sm:min-h-0"
          >
            {FORMAT_TABS.map((tab) => {
              const active = format === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`export-tab-${tab.id}`}
                  onClick={() => setFormat(tab.id)}
                  className={cn(
                    'inline-flex min-h-[34px] touch-manipulation items-center rounded px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring sm:h-7 sm:min-h-0 sm:px-2',
                    active
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="relative flex min-w-0 max-w-full flex-1 flex-col overflow-hidden rounded-lg border border-border bg-muted/30">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5">
          <span className="font-mono text-[11px] text-muted-foreground">
            {format === 'css' && 'tokens.css (@supports oklch)'}
            {format === 'tailwind' && 'theme.css (Tailwind v4)'}
            {format === 'json' && 'tokens.json'}
          </span>

          <div className="flex items-center gap-2">
            <span
              role="status"
              aria-live="polite"
              data-visible={Boolean(statusMessage)}
              data-testid="export-copy-status"
              className="oklch-copy-status font-mono text-[11px] text-foreground"
            >
              {statusMessage}
            </span>
            <button
              type="button"
              {...invokerAttrs}
              data-copied={copyState === 'copied' ? '' : undefined}
              data-failed={copyState === 'failed' ? '' : undefined}
              data-testid="export-copy-button"
              className="inline-flex min-h-[38px] min-w-16 touch-manipulation items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:min-h-7"
            >
              {copyState === 'copied'
                ? <Check className="size-3.5" aria-hidden="true" />
                : <Copy className="size-3.5" aria-hidden="true" />}
              <span>{copyState === 'copied' ? '복사됨' : '복사'}</span>
            </button>
          </div>
        </div>

        <pre
          tabIndex={0}
          className="max-h-72 max-w-full flex-1 overflow-x-auto overflow-y-auto font-mono text-foreground focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ring"
        >
          <code id={codeId} ref={codeRef} data-testid="export-code">
            {output}
          </code>
        </pre>
      </div>
    </section>
  );
}
