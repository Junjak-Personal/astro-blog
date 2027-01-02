import type { Locale } from '@/i18n';
import { useState } from 'react';
import { createTranslator } from '@/i18n';
import { LabButton, LabFrame, LabSlider } from '../LocalFirstCrdtPost/LabFrame';
import { messages } from './messages';

export function Samples({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [share, setShare] = useState(5);
  const [count, setCount] = useState(4);
  const miss = (n: number) => (1 - share / 100) ** n;
  const needed = Math.ceil(Math.log(0.05) / Math.log(1 - share / 100));
  const curve = Array.from({ length: 101 }, (_, i) => `${28 + i * 3},${125 - miss(i) * 100}`).join(' ');
  return (
    <LabFrame
      locale={locale}
      badge="02"
      title={t('infra-lab.chance', 'Chance of zero hits')}
      hint={t('infra-lab.independent', 'Independent requests')}
      testId="ecs-samples-lab"
      onReset={() => {
        setShare(5);
        setCount(4);
      }}
      stage={(
        <div className="grid items-center gap-3 md:grid-cols-[1fr_2fr]">
          <div aria-live="polite">
            <div className="font-mono text-4xl font-bold text-sky-700 dark:text-sky-300">
              {(miss(count) * 100).toFixed(1)}
              %
            </div>
            <div className="mt-2 text-sm">
              {t('infra-lab.target', 'Requests for a 95% chance of a hit')}
              {' '}
              <b>{needed}</b>
            </div>
          </div>
          <svg
            viewBox="0 0 350 150"
            className="w-full text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          >
            <text x="5" y="13" className="fill-muted-foreground text-[11px]">%</text>
            <text x="105" y="143" textAnchor="middle" className="fill-muted-foreground text-[10px]">{t('infra-lab.requests', 'Large export requests')}</text>
            <defs>
              <linearGradient id="miss-fill" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".4" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".03" />
              </linearGradient>
            </defs>
            {[0, 50, 100].map((n) => (
              <g key={n} className="fill-muted-foreground text-[11px]">
                <path d={`M28 ${125 - n}h300`} stroke="currentColor" opacity=".22" />
                <text x="23" y={129 - n} textAnchor="end">
                  {n}
                </text>
                <text x={28 + n * 3} y="143" textAnchor="middle">
                  {n}
                </text>
              </g>
            ))}
            <polygon points={`28,125 ${curve} 328,125`} fill="url(#miss-fill)" />
            <polyline points={curve} stroke="currentColor" strokeWidth="2.5" fill="none" />
            <path
              d={`M28 120H328 M${28 + count * 3} 125V${125 - miss(count) * 100}`}
              stroke="currentColor"
              strokeDasharray="4 3"
            />
            <circle
              cx={28 + count * 3}
              cy={125 - miss(count) * 100}
              r="5"
              fill="currentColor"
              className="stroke-background"
              strokeWidth="2"
            />
          </svg>
        </div>
      )}
      controls={(
        <div className="grid gap-3 sm:grid-cols-2">
          <LabSlider
            id="ecs-share"
            label={t('infra-lab.share', 'New traffic')}
            min={1}
            max={50}
            step={1}
            value={share}
            displayValue={`${share}%`}
            testId="ecs-share-input"
            onChange={setShare}
          />
          <LabSlider
            id="ecs-count"
            label={t('infra-lab.requests', 'Large export requests')}
            min={0}
            max={100}
            step={1}
            value={count}
            displayValue={String(count)}
            testId="ecs-count-input"
            onChange={setCount}
          />
        </div>
      )}
    />
  );
}

export function Rollout({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const stages = [
    t('infra-lab.first', 'First pause · Check 1,001 rows via the test route.'),
    t('infra-lab.second', 'After 10 min · At the second pause 5% still goes to green.'),
    t('infra-lab.full', 'Full cutover · Blue stays up for five minutes.'),
    t('infra-lab.done', 'Complete · Blue tasks stopped.'),
    t('infra-lab.rollback', 'Rolled back · All traffic is on blue.'),
  ];
  const [step, setStep] = useState(0);
  const green = [0, 5, 100, 100, 0][step];
  return (
    <LabFrame
      locale={locale}
      badge="03"
      testId="ecs-rollout-lab"
      title={t('infra-lab.traffic', 'Two traffic shifts')}
      hint={t('infra-lab.fast', 'Time-compressed simulation')}
      onReset={() => setStep(0)}
      stage={(
        <div>
          <svg
            viewBox="0 0 360 142"
            className="mx-auto w-full max-w-lg font-mono text-xs"
            aria-hidden="true"
          >
            <rect x="6" y="48" width="78" height="46" rx="11" className="fill-muted stroke-border" />
            <text x="45" y="75" textAnchor="middle" className="fill-foreground font-bold">
              ALB
            </text>
            {[100 - green, green].map((pct, i) => {
              const y = i ? 111 : 31;
              const path = `M84 71 C146 71 142 ${y} 211 ${y}`;
              return (
                <g
                  key={y}
                  className={
                    i ? 'text-emerald-600 dark:text-emerald-400' : 'text-sky-600 dark:text-sky-400'
                  }
                >
                  <path
                    d={path}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={pct ? 3 + pct * 0.1 : 1.5}
                    opacity={pct ? 0.5 : 0.25}
                    strokeDasharray={pct ? undefined : '4 4'}
                  />
                  {pct > 0 && (
                    <path
                      d={path}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray="2 13"
                      className="motion-reduce:hidden"
                    >
                      <animate
                        attributeName="stroke-dashoffset"
                        from="15"
                        to="0"
                        dur={pct === 5 ? '1.2s' : '.45s'}
                        repeatCount="indefinite"
                      />
                    </path>
                  )}
                  <rect
                    x="211"
                    y={y - 24}
                    width="142"
                    height="48"
                    rx="10"
                    stroke="currentColor"
                    fill="currentColor"
                    fillOpacity=".08"
                  />
                  <text x="223" y={y + 5} fill="currentColor" fontWeight="bold">
                    {i ? 'GREEN' : 'BLUE'}
                  </text>
                  <text x="340" y={y + 6} textAnchor="end" className="fill-foreground text-lg">
                    {pct}
                    %
                  </text>
                </g>
              );
            })}
          </svg>
          <div role="status" className="mt-2 text-sm">
            {stages[step]}
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap justify-end gap-2">
          {step < 2 && (
            <LabButton testId="ecs-rollout-back" onClick={() => setStep(4)}>
              {t('infra-lab.back', '15 min timeout · Roll back')}
            </LabButton>
          )}
          <LabButton
            testId="ecs-rollout-next"
            variant="primary"
            onClick={() => setStep(step >= 3 ? 0 : step + 1)}
          >
            {step >= 3
              ? t('infra-lab.again', 'Restart')
              : step === 2
                ? t('infra-lab.finish', 'Check after 5 min')
                : step === 1
                  ? t('infra-lab.approve_all', 'Approve 100%')
                  : t('infra-lab.approve', 'Approve 5%')}
          </LabButton>
        </div>
      )}
    />
  );
}

export function Pool({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [tasks, setTasks] = useState(4);
  const [pool, setPool] = useState(12);
  const total = tasks * pool * 2;
  return (
    <LabFrame
      locale={locale}
      badge="04"
      testId="ecs-pool-lab"
      title={t('infra-lab.connections', 'Connection ceiling')}
      hint={t('infra-lab.square', 'One slot per connection')}
      onReset={() => {
        setTasks(4);
        setPool(12);
      }}
      stage={(
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm" role="status">
            <b className="font-mono">
              {`${tasks} × 2 × ${pool} = ${total} / 80`}
            </b>
            <b
              className={
                total > 80
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }
            >
              {total > 80 ? t('infra-lab.over', 'Over budget') : t('infra-lab.remaining', 'Available')}
              {' '}
              {Math.abs(total - 80)}
            </b>
          </div>
          <div aria-hidden="true" className="my-4 grid grid-cols-20 gap-1">
            {Array.from({ length: Math.max(80, total) }, (_, i) => (
              <span
                key={i}
                className={`h-3 rounded-xs motion-safe:transition-colors ${i >= 80 ? 'bg-rose-500' : i >= total ? 'bg-muted' : i < total / 2 ? 'bg-sky-500' : 'bg-emerald-500'}`}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-4 font-mono text-xs">
            <span className="text-sky-700 dark:text-sky-300">
              {`■ BLUE ${total / 2}`}
            </span>
            <span className="text-emerald-700 dark:text-emerald-300">
              {`■ GREEN ${total / 2}`}
            </span>
            <span className="text-rose-700 dark:text-rose-300">
              ■
              {' '}
              {t('infra-lab.over', 'Over budget')}
            </span>
          </div>
        </div>
      )}
      controls={(
        <div className="grid gap-3 sm:grid-cols-2">
          <LabSlider
            id="ecs-tasks"
            label={t('infra-lab.tasks', 'Tasks per revision')}
            min={1}
            max={5}
            step={1}
            value={tasks}
            displayValue={String(tasks)}
            testId="ecs-tasks-input"
            onChange={setTasks}
          />
          <LabSlider
            id="ecs-pool"
            label={t('infra-lab.pool', 'Pool per task')}
            min={1}
            max={16}
            step={1}
            value={pool}
            displayValue={String(pool)}
            testId="ecs-pool-input"
            onChange={setPool}
          />
        </div>
      )}
    />
  );
}
