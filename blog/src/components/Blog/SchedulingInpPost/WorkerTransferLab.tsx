import type { LabLocale, OptionItem } from './types';
import type {
  BufferSizeMb,
  ManagedTransferWorker,
  TransferMode,
  WorkerTransferResult,
} from './workerTransferEngine';
import { ArrowLeftRight, Copy, Cpu, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotion } from './hooks';
import { SCHED_LABS_COPY } from './i18n';
import { LabButton, LabFrame, LabSegmented } from './LabFrame';
import { createManagedTransferWorker, formatBytes } from './workerTransferEngine';

interface WorkerTransferLabProps {
  locale: LabLocale;
}

type SizeValue = '4' | '16' | '32';

const HEX_BINS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F'] as const;

function subscribeNoop() {
  return () => {};
}
function getWorkerSupportedClient(): boolean {
  return typeof Worker === 'function' && typeof Blob === 'function' && typeof URL !== 'undefined';
}
function getWorkerSupportedServer(): boolean {
  return false;
}

export function WorkerTransferLab({ locale }: WorkerTransferLabProps) {
  const copy = SCHED_LABS_COPY[locale];
  const reducedMotion = useReducedMotion();
  const workerRef = useRef<ManagedTransferWorker | null>(null);

  const workerReady = useSyncExternalStore(subscribeNoop, getWorkerSupportedClient, getWorkerSupportedServer);
  const [sizeValue, setSizeValue] = useState<SizeValue>('16');
  const [busy, setBusy] = useState(false);
  const [latest, setLatest] = useState<WorkerTransferResult | null>(null);
  const [resultsByMode, setResultsByMode] = useState<Partial<Record<TransferMode, WorkerTransferResult>>>({});

  // Create inline Blob Web Worker on mount and terminate cleanly on unmount
  useEffect(() => {
    const managed = createManagedTransferWorker();
    workerRef.current = managed;

    return () => {
      managed.dispose();
      workerRef.current = null;
    };
  }, []);

  const sizeOptions = useMemo<readonly OptionItem<SizeValue>[]>(
    () => [
      { value: '4', label: '4 MB' },
      { value: '16', label: '16 MB' },
      { value: '32', label: '32 MB' },
    ],
    [],
  );

  const sizeMb = Number(sizeValue) as BufferSizeMb;

  async function runSingle(mode: TransferMode) {
    const worker = workerRef.current;
    if (!worker || busy)
      return;

    setBusy(true);
    try {
      const result = await worker.runTransfer(mode, sizeMb);
      setLatest(result);
      setResultsByMode((prev) => ({
        ...prev,
        [mode]: result,
      }));
    }
    finally {
      setBusy(false);
    }
  }

  async function runCompareBoth() {
    const worker = workerRef.current;
    if (!worker || busy)
      return;

    setBusy(true);
    try {
      const cloneResult = await worker.runTransfer('clone', sizeMb);
      setResultsByMode((prev) => ({ ...prev, clone: cloneResult }));
      setLatest(cloneResult);

      const transferResult = await worker.runTransfer('transfer', sizeMb);
      setResultsByMode((prev) => ({ ...prev, transfer: transferResult }));
      setLatest(transferResult);
    }
    finally {
      setBusy(false);
    }
  }

  function handleReset() {
    setLatest(null);
    setResultsByMode({});
  }

  const maxBin = latest ? Math.max(1, ...latest.histogram) : 1;
  const cloneRow = resultsByMode.clone;
  const transferRow = resultsByMode.transfer;

  return (
    <LabFrame
      locale={locale}
      badge={copy.workerTransfer.badge}
      title={copy.workerTransfer.title}
      hint={copy.workerTransfer.hint}
      testId="sched-lab-worker-transfer"
      reducedMotion={reducedMotion}
      onReset={handleReset}
      headerExtra={(
        <span
          data-testid="sched-worker-status"
          className={cn(
            'rounded border px-2 py-0.5 font-mono text-[11px]',
            workerReady
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-border bg-background text-muted-foreground',
          )}
        >
          {workerReady ? copy.workerTransfer.workerActive : copy.workerTransfer.workerFallback}
        </span>
      )}
      stage={(
        <div className="flex flex-col gap-3">
          {/* Buffer Ownership State */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-md border border-border bg-card px-3 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">{copy.workerTransfer.mainThread}</span>
                {latest && (
                  <span
                    data-testid="sched-worker-ownership-tag"
                    className={cn(
                      'font-mono text-[11px] font-medium',
                      latest.detachedOnSend
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400',
                    )}
                  >
                    {latest.detachedOnSend ? copy.workerTransfer.detachedTag : copy.workerTransfer.retainedTag}
                  </span>
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[11px] text-muted-foreground">{copy.workerTransfer.beforeSend}</div>
                  <div data-testid="sched-worker-before-bytes" className="font-semibold text-foreground">
                    {latest ? formatBytes(latest.beforeByteLength) : `${sizeMb}.0 MB`}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">{copy.workerTransfer.afterSend}</div>
                  <div
                    data-testid="sched-worker-after-bytes"
                    className={cn(
                      'font-semibold',
                      latest?.detachedOnSend ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
                    )}
                  >
                    {latest ? `${latest.afterSendByteLength.toLocaleString('en-US')} B` : '—'}
                  </div>
                </div>
              </div>
              {latest && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {latest.detachedOnSend ? copy.workerTransfer.zeroCopyNote : copy.workerTransfer.duplicateNote}
                </p>
              )}
            </div>

            <div className="rounded-md border border-border bg-card px-3 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <Cpu className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  {copy.workerTransfer.workerThread}
                </span>
                {latest && (
                  <span data-testid="sched-worker-checksum" className="font-mono text-[11px] text-muted-foreground">
                    {`${copy.workerTransfer.checksumLabel}: ${latest.checksumHex}`}
                  </span>
                )}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-[11px] text-muted-foreground">{copy.workerTransfer.postCallMs}</div>
                  <div data-testid="sched-worker-post-ms" className="font-semibold text-foreground">
                    {latest ? `${latest.postCallMs.toFixed(2)}ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">{copy.workerTransfer.workerComputeMs}</div>
                  <div className="font-semibold text-foreground">
                    {latest ? `${latest.workerComputeMs.toFixed(2)}ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">{copy.workerTransfer.roundTripMs}</div>
                  <div data-testid="sched-worker-rtt-ms" className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {latest ? `${latest.roundTripMs.toFixed(2)}ms` : '—'}
                  </div>
                </div>
              </div>
              {latest && (
                <div className="mt-2 font-mono text-[11px] text-muted-foreground">
                  {`${copy.workerTransfer.returnedSize}: ${formatBytes(latest.returnedByteLength)}`}
                </div>
              )}
            </div>
          </div>

          {/* 16-bin Worker Histogram */}
          {latest
            ? (
                <div className="rounded-md border border-border bg-card px-3 py-2">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{copy.workerTransfer.histogramTitle}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      0x00 .. 0xFF
                    </span>
                  </div>
                  <svg
                    data-testid="sched-worker-histogram"
                    viewBox="0 0 320 52"
                    className="sched-svg h-14"
                    role="img"
                    aria-label={copy.workerTransfer.histogramTitle}
                  >
                    {latest.histogram.map((count, idx) => {
                      const binLabel = HEX_BINS[idx] ?? String(idx);
                      const height = Math.max(4, Math.round((count / maxBin) * 38));
                      const x = idx * 20 + 2;
                      const y = 42 - height;
                      return (
                        <g key={binLabel}>
                          <rect
                            x={x}
                            y={y}
                            width="16"
                            height={height}
                            rx="2"
                            fill="#10b981"
                            fillOpacity={idx % 2 === 0 ? '0.82' : '0.62'}
                          />
                          <text
                            x={x + 8}
                            y="51"
                            textAnchor="middle"
                            fill="currentColor"
                            opacity="0.6"
                            fontSize="7.5"
                            fontFamily="monospace"
                          >
                            {binLabel}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )
            : (
                <div className="rounded-md border border-dashed border-border bg-muted/20 px-3 py-4 text-center text-xs text-muted-foreground">
                  {copy.workerTransfer.idlePrompt}
                </div>
              )}

          {/* Clone vs Transfer Comparison Table */}
          {(cloneRow || transferRow) && (
            <div className="sched-table-wrap rounded-md border border-border bg-card">
              <table data-testid="sched-worker-comparison" className="text-left text-xs">
                <thead className="bg-muted/35 text-muted-foreground">
                  <tr>
                    <th>{copy.workerTransfer.comparisonTitle}</th>
                    <th className="text-right">{copy.workerTransfer.afterSend}</th>
                    <th className="text-right">{copy.workerTransfer.postCallMs}</th>
                    <th className="text-right">{copy.workerTransfer.roundTripMs}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-mono font-medium">{copy.workerTransfer.modeClone}</td>
                    <td className="text-right font-mono tabular-nums">
                      {cloneRow ? `${cloneRow.afterSendByteLength.toLocaleString('en-US')} B` : '—'}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {cloneRow ? `${cloneRow.postCallMs.toFixed(2)}ms` : '—'}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {cloneRow ? `${cloneRow.roundTripMs.toFixed(2)}ms` : '—'}
                    </td>
                  </tr>
                  <tr className="bg-emerald-500/5">
                    <td className="font-mono font-medium">{copy.workerTransfer.modeTransfer}</td>
                    <td className="text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {transferRow ? `${transferRow.afterSendByteLength.toLocaleString('en-US')} B` : '—'}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {transferRow ? `${transferRow.postCallMs.toFixed(2)}ms` : '—'}
                    </td>
                    <td className="text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {transferRow ? `${transferRow.roundTripMs.toFixed(2)}ms` : '—'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      controls={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LabSegmented
            label={copy.workerTransfer.sizeLabel}
            options={sizeOptions}
            value={sizeValue}
            onChange={(next) => {
              if (!busy)
                setSizeValue(next);
            }}
            testIdPrefix="sched-worker-size"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <LabButton
              testId="sched-worker-run-clone"
              disabled={busy}
              onClick={() => void runSingle('clone')}
              icon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {copy.workerTransfer.runClone}
            </LabButton>
            <LabButton
              testId="sched-worker-run-transfer"
              variant="primary"
              disabled={busy}
              onClick={() => void runSingle('transfer')}
              icon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {copy.workerTransfer.runTransfer}
            </LabButton>
            <LabButton
              testId="sched-worker-compare"
              disabled={busy}
              onClick={() => void runCompareBoth()}
              icon={<ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {copy.workerTransfer.compareBoth}
            </LabButton>
          </div>
        </div>
      )}
    />
  );
}
