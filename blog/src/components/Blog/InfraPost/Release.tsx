import type { Locale } from '@/i18n';
import { useState } from 'react';
import { createTranslator } from '@/i18n';
import { LabButton, LabFrame, LabSlider } from '../LocalFirstCrdtPost/LabFrame';
import { messages } from './messages';

export function Strategies({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [phase, setPhase] = useState(1);
  const routes = [
    { name: 'Rolling', share: null },
    { name: 'Blue/Green', share: [0, 0, 0, 0, 100][phase] },
    { name: 'Linear', share: 25 * phase },
    { name: 'Canary', share: [0, 5, 5, 5, 100][phase] },
  ];
  return (
    <LabFrame
      locale={locale}
      badge="01"
      title={t('infra-lab.strategies', 'Four release strategies')}
      hint={t('infra-lab.snapshot', 'Illustrative equal intervals')}
      testId="ecs-strategy-lab"
      onReset={() => setPhase(1)}
      stage={(
        <div className="grid gap-4 text-sm" role="status">
          {routes.map(({ name, share }) => (
            <div className="grid items-center gap-1.5 sm:grid-cols-[7rem_1fr]" key={name}>
              <div className="font-mono font-semibold">{name}</div>
              {share === null
                ? (
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4].map((n) => (
                        <span
                          key={n}
                          className={`flex-1 rounded-md py-1.5 text-center font-mono text-xs text-white ${n <= phase ? 'bg-emerald-700' : 'bg-sky-700'}`}
                        >
                          {n <= phase ? 'v2' : 'v1'}
                        </span>
                      ))}
                      <span className="w-16 text-right font-mono text-xs">
                        {`v2 ${phase}/4`}
                      </span>
                    </div>
                  )
                : (
                    <div className="flex items-center gap-1">
                      <div className="flex h-6 flex-1 justify-end overflow-hidden rounded-md bg-sky-700">
                        <div
                          className="h-full bg-emerald-600 motion-safe:transition-[width]"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <span className="w-16 text-right font-mono text-xs">
                        {`v2 ${share}%`}
                      </span>
                    </div>
                  )}
            </div>
          ))}
          <div className="text-xs leading-relaxed text-muted-foreground">
            {t(
              'infra-lab.legend',
              'Top row shows four task versions. Other rows show traffic weights. Blue is v1, green is v2.',
            )}
          </div>
        </div>
      )}
      controls={(
        <LabSlider
          id="release-phase"
          testId="ecs-strategy-input"
          label={t('infra-lab.time', 'Elapsed time')}
          min={0}
          max={4}
          step={1}
          displayValue={`T + ${phase * 5} min`}
          value={phase}
          onChange={setPhase}
        />
      )}
    />
  );
}

export function Decision({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const scenarios = [
    { title: t('infra-lab.none', 'No sample'), count: 0, failed: 0, invalid: 0 },
    { title: t('infra-lab.partial', 'Missing rows'), count: 20, failed: 0, invalid: 1 },
    { title: t('infra-lab.http', 'HTTP error'), count: 20, failed: 1, invalid: 0 },
    { title: t('infra-lab.slow', 'Few samples'), count: 4, failed: 0, invalid: 0 },
    { title: t('infra-lab.pass', 'Checks pass'), count: 20, failed: 0, invalid: 0 },
  ];
  const [scenario, setScenario] = useState(1);
  const { count, failed, invalid } = scenarios[scenario];
  const blocked = failed + invalid > 0;
  const verdict = blocked ? 'ROLLBACK' : count < 20 ? 'HOLD' : 'CONTINUE';
  return (
    <LabFrame
      locale={locale}
      badge="05"
      title={t('infra-lab.decide', 'Second approval')}
      hint={t('infra-lab.policy', 'Example policy')}
      testId="ecs-decision-lab"
      onReset={() => setScenario(1)}
      stage={(
        <div role="status">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-muted p-3">
              <div className="text-xs">{t('infra-lab.all_5xx', '5xx across all requests')}</div>
              <div className="mt-1 font-mono text-lg">
                {failed}
                {' '}
                / 60,000
              </div>
              <div className="text-sm">
                {((100 * failed) / 60000).toFixed(4)}
                %
              </div>
            </div>
            <div className="rounded-lg bg-muted p-3">
              <div className="text-xs">{t('infra-lab.bad_export', 'Failed v2 exports')}</div>
              <div className="mt-1 font-mono text-lg">
                {`${failed + invalid} / ${count}`}
              </div>
              <div className="text-sm">{count ? `${(100 * (failed + invalid)) / count}%` : '—'}</div>
            </div>
          </div>
          <div className="my-3 grid grid-cols-10 gap-1" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                className={`rounded border border-border py-1 text-center font-bold ${i >= count ? 'bg-muted text-muted-foreground' : i < failed + invalid ? 'bg-rose-700 text-white' : 'bg-emerald-700 text-white'}`}
              >
                {i >= count ? '·' : i < failed + invalid ? '×' : '✓'}
              </span>
            ))}
          </div>
          <div className="text-sm">
            <b className="mr-2 font-mono">{verdict}</b>
            {invalid
              ? t('infra-lab.invalid', 'HTTP 200 but row 501 is wrong.')
              : failed
                ? t('infra-lab.failed', 'One large export returned HTTP 500.')
                : count < 20
                  ? t('infra-lab.wait', 'Wait for 20 attempts.')
                  : t('infra-lab.ready', 'All 20 responses and files passed.')}
          </div>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap justify-end gap-1.5">
          {scenarios.map(({ title }, i) => (
            <LabButton
              key={title}
              variant={scenario === i ? 'primary' : 'default'}
              onClick={() => setScenario(i)}
              testId={`ecs-decision-select-${i}`}
            >
              {title}
            </LabButton>
          ))}
        </div>
      )}
    />
  );
}
