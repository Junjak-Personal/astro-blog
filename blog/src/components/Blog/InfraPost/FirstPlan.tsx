import type { Locale } from '@/i18n';
import { useState } from 'react';
import { createTranslator } from '@/i18n';
import { LabButton, LabFrame } from '../LocalFirstCrdtPost/LabFrame';
import { messages } from './messages';

export function FirstPlan({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [step, setStep] = useState(0);
  const [edited, setEdited] = useState(false);
  const reset = () => {
    setStep(0);
    setEdited(false);
  };
  const value = edited ? 4 : 2;
  const commands = [
    'terraform init',
    'terraform plan -out=first.plan',
    'terraform apply first.plan',
    'terraform plan',
  ];
  const hints = [
    t('infra-lab.written', 'Only the file exists. Nothing is managed yet.'),
    t('infra-lab.initialized', 'Initialized. Run plan to preview the creation.'),
    edited
      ? t(
          'infra-lab.frozen',
          'The file says 4. The saved plan still says 2. Which value will be applied?',
        )
      : t('infra-lab.saved', 'Plan saved. Try editing the file before applying.'),
    t('infra-lab.used', 'The saved plan recorded 2. Run another plan.'),
    edited
      ? t('infra-lab.newdiff', 'The new plan proposes 2 → 4. The saved state still holds 2.')
      : t('infra-lab.nodiff', 'File and state agree. No work remains.'),
  ];
  return (
    <LabFrame
      locale={locale}
      badge="01"
      title={t('infra-lab.fileplan', 'File and saved plan')}
      hint="terraform_data.api"
      testId="tf-first-lab"
      onReset={reset}
      stage={(
        <div role="status">
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            {[
              { name: 'main.tf', n: value, color: 'bg-violet-500' },
              { name: 'first.plan', n: step >= 2 ? 2 : 0, color: 'bg-sky-500' },
              { name: 'state', n: step >= 3 ? 2 : 0, color: 'bg-emerald-500' },
            ].map(({ name, n, color }) => (
              <div key={name} className="rounded-lg border border-border bg-muted/40 px-1 py-3">
                <div className="text-xs">{name}</div>
                <div className="my-1 text-2xl font-bold">{n || '—'}</div>
                <div className="mx-auto flex max-w-24 justify-center gap-1">
                  {[1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`h-4 w-4 rounded-sm ${i <= n ? color : 'border border-dashed border-muted-foreground/50'}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="my-3 rounded-md bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100">
            {step === 0 ? 'input = 2' : `$ ${commands[step - 1]}`}
            <div className="text-emerald-300">
              {
                [
                  '',
                  'Initialized',
                  '+ terraform_data.api · input = 2',
                  '1 added · input = 2',
                  edited ? '~ input = 2 → 4' : 'No changes.',
                ][step]
              }
            </div>
          </div>
          <div className="text-sm">{hints[step]}</div>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap justify-end gap-2">
          {step === 2 && (
            <LabButton testId="tf-first-edit" onClick={() => setEdited(!edited)}>
              main.tf →
              {' '}
              {edited ? 2 : 4}
            </LabButton>
          )}
          <LabButton
            testId="tf-first-next"
            variant="primary"
            onClick={() => (step === 4 ? reset() : setStep(step + 1))}
          >
            {step === 4
              ? t('infra-lab.again', 'Restart')
              : ['init', 'plan', 'apply first.plan', 'plan'][step]}
          </LabButton>
        </div>
      )}
    />
  );
}
