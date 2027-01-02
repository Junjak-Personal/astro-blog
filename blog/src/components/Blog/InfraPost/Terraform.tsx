import type { Locale } from '@/i18n';
import { useState } from 'react';
import { createTranslator } from '@/i18n';
import { LabButton, LabFrame, LabSlider } from '../LocalFirstCrdtPost/LabFrame';
import { messages } from './messages';

export function Replace({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [replace, setReplace] = useState(false);
  return (
    <LabFrame
      locale={locale}
      badge="02"
      title={t('infra-lab.change', 'Change one number')}
      testId="tf-change-lab"
      hint="terraform_data.api"
      onReset={() => setReplace(false)}
      stage={(
        <div role="status">
          <div className="flex items-center justify-center gap-3 py-4 font-mono text-sm">
            <div className="rounded-xl border border-sky-500 bg-sky-500/10 px-4 py-3 text-center">
              ID · A
              <div className="text-2xl">2</div>
            </div>
            <div className="text-center">
              {replace ? '-/+' : '~'}
              <div>⟶</div>
            </div>
            <div
              className={`rounded-xl border px-4 py-3 text-center ${replace ? 'border-rose-500 bg-rose-500/10' : 'border-emerald-500 bg-emerald-500/10'}`}
            >
              {replace ? 'ID · B' : 'ID · A'}
              <div className="text-2xl">4</div>
            </div>
          </div>
          <div className="rounded-lg bg-slate-950 p-3 font-mono text-xs leading-6 text-slate-100">
            <div>~ input = 2 → 4</div>
            {replace && <div className="text-rose-300">+ triggers_replace = 4</div>}
            <div className="text-emerald-300">
              {replace ? '1 to add, 0 to change, 1 to destroy' : '0 to add, 1 to change, 0 to destroy'}
            </div>
          </div>
          <div className="mt-3 text-sm">
            {replace
              ? t('infra-lab.newid', 'Destroy A and create B. This plan includes a deletion.')
              : t('infra-lab.sameid', 'Update A in place. Its ID stays the same.')}
          </div>
        </div>
      )}
      controls={(
        <div className="flex justify-end">
          <LabButton testId="tf-change-toggle" onClick={() => setReplace(!replace)}>
            {replace
              ? t('infra-lab.remove_trigger', 'Remove replacement trigger')
              : t('infra-lab.add_trigger', 'Add replacement trigger')}
          </LabButton>
        </div>
      )}
    />
  );
}

export function Drift({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [desired, setDesired] = useState(2);
  const [live, setLive] = useState(2);
  const [saved, setSaved] = useState(2);
  const [ignore, setIgnore] = useState(false);
  const [phase, setPhase] = useState<'edit' | 'plan' | 'applied'>('edit');
  const target = ignore ? live : desired;
  const change = target !== live;
  const reset = () => {
    setDesired(2);
    setLive(2);
    setSaved(2);
    setIgnore(false);
    setPhase('edit');
  };
  return (
    <LabFrame
      locale={locale}
      badge="03"
      title={t('infra-lab.drift', 'Who owns the count?')}
      testId="tf-drift-lab"
      hint="aws_ecs_service.api"
      onReset={reset}
      stage={(
        <div role="status">
          <div className="grid grid-cols-3 gap-2">
            {[desired, saved, live].map((value, i) => (
              <div
                key={['main.tf', 'state', 'ECS'][i]}
                className="rounded-lg border border-border bg-muted/40 p-2 text-center"
              >
                <div className="font-mono text-xs">{['main.tf', 'state', 'ECS'][i]}</div>
                <div className="my-2 font-mono text-2xl font-semibold">{value}</div>
                <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                  {Array.from({ length: 8 }, (_, j) => (
                    <span
                      key={j}
                      className={`h-4 rounded-sm border motion-safe:transition-colors ${j >= value ? 'border-dashed border-muted-foreground/40' : ['border-violet-500 bg-violet-500', 'border-sky-500 bg-sky-500', 'border-emerald-500 bg-emerald-500'][i]}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-slate-950 p-3 font-mono text-xs leading-6 text-slate-100">
            <div>
              {`desired_count = ${desired}`}
            </div>
            {ignore && <div className="text-amber-300">ignore_changes = [desired_count]</div>}
            {phase === 'plan' && (
              <div className="text-emerald-300">
                {change ? `~ desired_count = ${live} → ${target}` : 'No changes.'}
              </div>
            )}
          </div>
          <div className="mt-3 text-sm">
            {phase === 'applied'
              ? t('infra-lab.applied', 'Applied. Compare saved state and ECS.')
              : phase === 'edit'
                ? t('infra-lab.pending', 'Run plan to compare ECS with the code.')
                : change
                  ? t('infra-lab.planned', 'Applying changes the ECS count.')
                  : ignore
                    ? t('infra-lab.ignored', 'External control. The ECS count stays put.')
                    : t('infra-lab.equal', 'Already in sync.')}
          </div>
        </div>
      )}
      controls={(
        <div className="grid gap-3">
          <LabSlider
            id="tf-count"
            label={t('infra-lab.code', 'Count in code')}
            value={desired}
            displayValue={String(desired)}
            min={1}
            max={8}
            step={1}
            testId="tf-count-input"
            onChange={(n) => {
              setDesired(n);
              setPhase('edit');
            }}
          />
          <label className="flex min-h-9 items-center gap-2 font-mono text-xs">
            <input
              type="checkbox"
              className="size-4 accent-emerald-600"
              data-testid="tf-ignore-toggle"
              checked={ignore}
              onChange={(e) => {
                setIgnore(e.target.checked);
                setPhase('edit');
              }}
            />
            ignore_changes
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <LabButton
              testId="tf-scale-up"
              disabled={live === 6}
              onClick={() => {
                setLive(6);
                setPhase('edit');
              }}
            >
              {t('infra-lab.scale', 'Set ECS to 6')}
            </LabButton>
            <LabButton testId="tf-plan-run" onClick={() => setPhase('plan')}>
              plan
            </LabButton>
            <LabButton
              testId="tf-apply-run"
              variant="primary"
              disabled={phase !== 'plan'}
              onClick={() => {
                setLive(target);
                setSaved(target);
                setPhase('applied');
              }}
            >
              apply
            </LabButton>
          </div>
        </div>
      )}
    />
  );
}

export function Rename({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [moved, setMoved] = useState(false);
  return (
    <LabFrame
      locale={locale}
      badge="04"
      title={t('infra-lab.rename', 'Address and resource')}
      testId="tf-rename-lab"
      hint="terraform_data"
      onReset={() => setMoved(false)}
      stage={(
        <div role="status">
          <svg
            viewBox="0 0 330 135"
            className="mx-auto w-full max-w-md font-mono text-xs"
            aria-hidden="true"
          >
            {[0, 1].map((i) => (
              <g key={i} transform={`translate(0 ${i * 70})`}>
                <rect x="4" y="10" width="149" height="44" rx="9" className="fill-muted stroke-border" />
                <text x="78" y="36" textAnchor="middle" className="fill-foreground">
                  {i ? 'terraform_data.web' : 'terraform_data.api'}
                </text>
                {(!i || !moved) && (
                  <g>
                    <rect
                      x="240"
                      y="10"
                      width="85"
                      height="44"
                      rx="9"
                      className="fill-sky-500/10 stroke-sky-500"
                    />
                    <text x="282" y="36" textAnchor="middle" className="fill-foreground">
                      {i ? 'ID · B' : 'ID · A'}
                    </text>
                  </g>
                )}
              </g>
            ))}
            <path d="M153 32H240" strokeDasharray="4 3" stroke="currentColor" opacity=".45" />
            <path
              d={moved ? 'M153 102 C210 102 180 32 240 32' : 'M153 102H240'}
              strokeWidth="3"
              fill="none"
              className="stroke-emerald-500"
            />
            {!moved && (
              <path d="M179 24l16 16m0-16l-16 16" strokeWidth="3" className="stroke-rose-500" />
            )}
          </svg>
          <div className="rounded-lg bg-slate-950 p-3 font-mono text-xs leading-6 text-slate-100">
            {moved ? '0 to add, 0 to change, 0 to destroy' : '1 to add, 0 to change, 1 to destroy'}
          </div>
          <div className="mt-3 text-sm">
            {moved
              ? t('infra-lab.keep', 'The new address web points to the existing A.')
              : t('infra-lab.lose', 'Terraform sees a removed api and a new web.')}
          </div>
        </div>
      )}
      controls={(
        <div className="flex justify-end">
          <LabButton testId="tf-moved-toggle" onClick={() => setMoved(!moved)}>
            {moved ? t('infra-lab.without', 'Remove moved') : t('infra-lab.with', 'Add moved')}
          </LabButton>
        </div>
      )}
    />
  );
}
