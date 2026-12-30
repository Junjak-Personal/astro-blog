import type { ReductionAddressing } from './reductionModel';
import type { ComputeBackend, LabLocale } from './types';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Shuffle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useLabVisibility, useReducedMotion } from './hooks';
import { WEBGPU_LABS_COPY } from './i18n';
import { LabFrame, LabSegmented } from './LabFrame';
import {
  buildReductionTrace,
  buildReductionWgsl,
  generateInputData,
  runWebGpuReduction,
  WORKGROUP_SIZE,
} from './reductionModel';
import { acquireWebGPU, probeWebGPU } from './webgpu';

interface WorkgroupReductionLabProps {
  locale: LabLocale;
}

export function WorkgroupReductionLab({ locale }: WorkgroupReductionLabProps) {
  const copy = WEBGPU_LABS_COPY[locale];
  const wgCopy = copy.workgroup;
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const { hasEntered, isActive } = useLabVisibility(containerRef);

  const [arraySize, setArraySize] = useState<16 | 32>(16);
  const [addressing, setAddressing] = useState<ReductionAddressing>('sequential');
  const [seed, setSeed] = useState(42);
  const [stepIdx, setStepIdx] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [selectedGlobalId, setSelectedGlobalId] = useState<number | null>(0);

  const [webgpuSupported, setWebgpuSupported] = useState(false);
  const [backend, setBackend] = useState<ComputeBackend>('cpu');
  const [gpuResult, setGpuResult] = useState<{ sum: number; elapsedMs: number } | null>(null);
  const deviceRef = useRef<GPUDevice | null>(null);

  const inputData = useMemo(() => generateInputData(arraySize, seed), [arraySize, seed]);
  const trace = useMemo(
    () => buildReductionTrace(inputData, addressing, WORKGROUP_SIZE),
    [inputData, addressing],
  );
  const wgslCode = useMemo(
    () => buildReductionWgsl(addressing, WORKGROUP_SIZE),
    [addressing],
  );

  const clampedStepIdx = Math.min(stepIdx, trace.steps.length - 1);
  const step = trace.steps[clampedStepIdx];

  useEffect(() => {
    if (!hasEntered)
      return;
    let cancelled = false;
    void probeWebGPU().then((res) => {
      if (cancelled)
        return;
      setWebgpuSupported(res.supported);
      if (res.supported)
        setBackend('webgpu');
    });
    return () => {
      cancelled = true;
    };
  }, [hasEntered]);

  // Run real WebGPU compute shader verification when WebGPU backend is active
  useEffect(() => {
    if (!hasEntered || backend !== 'webgpu' || !webgpuSupported) {
      setGpuResult(null);
      return;
    }
    let cancelled = false;

    const execute = async () => {
      let device = deviceRef.current;
      if (!device) {
        const acquired = await acquireWebGPU();
        if (!acquired || cancelled) {
          if (!cancelled) {
            setWebgpuSupported(false);
            setBackend('cpu');
          }
          return;
        }
        device = acquired.device;
        deviceRef.current = device;
        void device.lost.then(() => {
          deviceRef.current = null;
          if (!cancelled)
            setBackend('cpu');
        });
      }

      try {
        const res = await runWebGpuReduction(device, inputData, addressing, WORKGROUP_SIZE);
        if (!cancelled)
          setGpuResult(res);
      }
      catch {
        if (!cancelled)
          setBackend('cpu');
      }
    };

    void execute();
    return () => {
      cancelled = true;
    };
  }, [hasEntered, backend, webgpuSupported, inputData, addressing]);

  useEffect(() => {
    return () => {
      deviceRef.current?.destroy();
      deviceRef.current = null;
    };
  }, []);

  // Auto-step timer when playing (pauses off-screen or under reduced motion)
  useEffect(() => {
    if (!playing || !isActive || reducedMotion)
      return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1 >= trace.steps.length ? 0 : prev + 1));
    }, 1150);
    return () => window.clearInterval(id);
  }, [playing, isActive, reducedMotion, trace.steps.length]);

  const handleReset = useCallback(() => {
    setArraySize(16);
    setAddressing('sequential');
    setSeed(42);
    setStepIdx(1);
    setPlaying(false);
    setSelectedGlobalId(0);
  }, []);

  const handleSizeChange = useCallback((next: '16' | '32') => {
    const parsed = next === '32' ? 32 : 16;
    setArraySize(parsed);
    setStepIdx(1);
    setSelectedGlobalId(0);
  }, []);

  const handleAddressingChange = useCallback((next: ReductionAddressing) => {
    setAddressing(next);
    setStepIdx(1);
  }, []);

  const phaseText = step.phase === 'load'
    ? wgCopy.phaseLoad
    : step.phase === 'reduce'
      ? `${wgCopy.phaseReduce} (stride = ${step.stride})`
      : step.phase === 'merge'
        ? wgCopy.phaseMerge
        : wgCopy.phaseDone;

  const activeWriteIds = useMemo(() => new Set(step.ops.map((op) => op.to)), [step.ops]);
  const activeReadBIds = useMemo(() => new Set(step.ops.map((op) => op.fromB)), [step.ops]);

  const selectedInfo = useMemo(() => {
    if (selectedGlobalId === null || selectedGlobalId >= inputData.length)
      return null;
    const wg = Math.floor(selectedGlobalId / WORKGROUP_SIZE);
    const lid = selectedGlobalId % WORKGROUP_SIZE;
    const currentVal = step.values[selectedGlobalId] ?? 0;
    const op = step.ops.find((o) => o.to === selectedGlobalId);
    return { wg, lid, gid: selectedGlobalId, currentVal, op };
  }, [selectedGlobalId, inputData.length, step.values, step.ops]);

  const metricText = gpuResult && backend === 'webgpu'
    ? `${wgCopy.gpuVerified} ${gpuResult.sum} · ${gpuResult.elapsedMs.toFixed(2)} ${copy.common.msUnit}`
    : `${wgCopy.parallelSteps}: ${step.parallelStepsSoFar}/${trace.totalParallelSteps}`;

  return (
    <div ref={containerRef}>
      <LabFrame
        locale={locale}
        badge={wgCopy.badge}
        title={wgCopy.title}
        hint={wgCopy.hint}
        testId="webgpu-lab-workgroup"
        reducedMotion={reducedMotion}
        backend={backend}
        webgpuSupported={webgpuSupported}
        onToggleBackend={() => setBackend((b) => (b === 'webgpu' ? 'cpu' : 'webgpu'))}
        metricText={metricText}
        wgslCode={wgslCode}
        wgslLabel={`reduction_${addressing}.wgsl`}
        onReset={handleReset}
        stageClassName="bg-background dark:bg-zinc-950 p-3 sm:p-4"
        stage={(
          <div className="flex flex-col gap-3">
            {/* Phase & complexity summary strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  data-testid="webgpu-lab-workgroup-step-badge"
                  className="shrink-0 rounded bg-emerald-600/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  {wgCopy.stepLabel}
                  {' '}
                  {clampedStepIdx}
                  /
                  {trace.steps.length - 1}
                </span>
                <span className="truncate font-medium text-foreground">{phaseText}</span>
              </div>
              {step.barrierAfter && (
                <span className="shrink-0 rounded border border-emerald-600/35 bg-emerald-600/10 px-1.5 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                  {wgCopy.barrierLabel}
                </span>
              )}
            </div>

            {/* Workgroup cards with SVG reduction arcs */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Array.from({ length: trace.numWorkgroups }, (_, wg) => {
                const base = wg * WORKGROUP_SIZE;
                const wgOps = step.ops.filter((op) => op.workgroup === wg && step.phase === 'reduce');

                return (
                  <div
                    key={wg}
                    className="rounded-md border border-border bg-card/80 p-2.5 dark:bg-zinc-900/70"
                  >
                    <div className="mb-1.5 flex items-center justify-between font-mono text-[11px]">
                      <span className="font-semibold text-foreground">
                        {wgCopy.workgroupPrefix}
                        {' '}
                        {wg}
                        {' '}
                        <span className="font-normal text-muted-foreground">
                          (workgroup_id.x =
                          {' '}
                          {wg}
                          )
                        </span>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        sum =
                        {' '}
                        {step.partialSums[wg]}
                      </span>
                    </div>

                    {/* SVG arc diagram showing active read -> write lanes */}
                    <svg
                      viewBox="0 0 320 34"
                      className="mb-1 h-8 w-full overflow-visible"
                      role="img"
                      aria-label={`Workgroup ${wg} reduction arcs`}
                    >
                      {wgOps.map((op) => {
                        const xFrom = (op.fromB - base + 0.5) * 40;
                        const xTo = (op.to - base + 0.5) * 40;
                        const midX = (xFrom + xTo) * 0.5;
                        const arcY = Math.max(4, 28 - Math.abs(xFrom - xTo) * 0.14);
                        return (
                          <g key={`${op.fromA}-${op.fromB}`}>
                            <path
                              d={`M ${xFrom} 31 Q ${midX} ${arcY} ${xTo} 31`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.75"
                              className="text-emerald-600 dark:text-emerald-400"
                            />
                            <circle
                              cx={xTo}
                              cy={31}
                              r="2.8"
                              className="fill-emerald-600 dark:fill-emerald-400"
                            />
                          </g>
                        );
                      })}
                      {wgOps.length === 0 && (
                        <line
                          x1="12"
                          y1="26"
                          x2="308"
                          y2="26"
                          stroke="currentColor"
                          strokeDasharray="3 4"
                          strokeWidth="1"
                          className="text-border"
                        />
                      )}
                    </svg>

                    {/* 8 shared memory slots */}
                    <div className="grid grid-cols-8 gap-1">
                      {Array.from({ length: WORKGROUP_SIZE }, (_, lid) => {
                        const gid = base + lid;
                        const val = step.values[gid] ?? 0;
                        const isWriter = activeWriteIds.has(gid) && step.phase === 'reduce';
                        const isSourceB = activeReadBIds.has(gid) && step.phase === 'reduce';
                        const isPartialResult = lid === 0 && (step.phase === 'merge' || step.phase === 'done');
                        const isSelected = selectedGlobalId === gid;

                        return (
                          <button
                            key={gid}
                            type="button"
                            onClick={() => setSelectedGlobalId(gid)}
                            data-testid={`webgpu-wg-cell-${gid}`}
                            className={cn(
                              'flex min-h-11 flex-col items-center justify-center rounded border px-0.5 py-1 font-mono transition-colors',
                              isWriter || isPartialResult
                                ? 'border-emerald-600 bg-emerald-600/15 text-foreground'
                                : isSourceB
                                  ? 'border-border bg-muted/70 text-muted-foreground'
                                  : 'border-border/70 bg-background text-muted-foreground/80',
                              isSelected && 'ring-2 ring-emerald-500 ring-offset-1 ring-offset-background',
                            )}
                          >
                            <span className="text-[11px] font-semibold tabular-nums text-foreground">
                              {val}
                            </span>
                            <span className="text-[9px] text-muted-foreground">
                              L
                              {lid}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Parallel vs Sequential counter & thread inspector */}
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid grid-cols-3 gap-1.5 rounded-md border border-border bg-muted/30 p-2 font-mono text-[11px]">
                <div>
                  <div className="text-muted-foreground">{wgCopy.activeThreads}</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                    {step.activeThreads}
                    /
                    {step.totalThreads}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{wgCopy.parallelSteps}</div>
                  <div className="mt-0.5 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {step.parallelStepsSoFar}
                    {' '}
                    <span className="font-normal text-muted-foreground">
                      (seq:
                      {' '}
                      {trace.totalSequentialOps}
                      )
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{wgCopy.exactSum}</div>
                  <div
                    data-testid="webgpu-lab-workgroup-sum"
                    className="mt-0.5 font-semibold tabular-nums text-foreground"
                  >
                    {step.finalSum ?? trace.exactSum}
                  </div>
                </div>
              </div>

              <div
                data-testid="webgpu-lab-workgroup-inspector"
                className="flex items-center rounded-md border border-border bg-muted/30 px-2.5 py-2 font-mono text-[11px] text-muted-foreground"
              >
                {selectedInfo
                  ? (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="text-foreground">
                          wid=
                          {selectedInfo.wg}
                        </span>
                        <span className="text-foreground">
                          lid=
                          {selectedInfo.lid}
                        </span>
                        <span className="text-foreground">
                          gid=
                          {selectedInfo.gid}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          shared[
                          {selectedInfo.lid}
                          ]=
                          {selectedInfo.currentVal}
                        </span>
                        {selectedInfo.op && (
                          <span>
                            (
                            {selectedInfo.op.valueA}
                            {' '}
                            +
                            {' '}
                            {selectedInfo.op.valueB}
                            {' '}
                            =
                            {' '}
                            {selectedInfo.op.result}
                            )
                          </span>
                        )}
                      </div>
                    )
                  : <span>{wgCopy.inspectorEmpty}</span>}
              </div>
            </div>
          </div>
        )}
        controls={(
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((prev) => Math.max(0, prev - 1));
                }}
                disabled={clampedStepIdx === 0}
                data-testid="webgpu-wg-prev"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 sm:h-7"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{wgCopy.prevStep}</span>
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                data-testid="webgpu-wg-play"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-emerald-600 bg-emerald-600 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-700 sm:h-7"
              >
                {playing
                  ? <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{playing ? copy.common.pause : copy.common.play}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((prev) => Math.min(trace.steps.length - 1, prev + 1));
                }}
                disabled={clampedStepIdx >= trace.steps.length - 1}
                data-testid="webgpu-wg-next"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 sm:h-7"
              >
                <span>{wgCopy.nextStep}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeed((s) => s + 17);
                  setStepIdx(0);
                }}
                data-testid="webgpu-wg-reseed"
                className="inline-flex h-8 touch-manipulation items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-7"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{wgCopy.reseed}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <LabSegmented<'16' | '32'>
                label={wgCopy.arraySize}
                value={arraySize === 32 ? '32' : '16'}
                onChange={handleSizeChange}
                testIdPrefix="webgpu-wg-size"
                options={[
                  { value: '16', label: '16 (2 WG)' },
                  { value: '32', label: '32 (4 WG)' },
                ]}
              />
              <LabSegmented<ReductionAddressing>
                label={wgCopy.addressing}
                value={addressing}
                onChange={handleAddressingChange}
                testIdPrefix="webgpu-wg-addr"
                options={[
                  { value: 'sequential', label: wgCopy.sequential },
                  { value: 'interleaved', label: wgCopy.interleaved },
                ]}
              />
            </div>
          </div>
        )}
      />
    </div>
  );
}
