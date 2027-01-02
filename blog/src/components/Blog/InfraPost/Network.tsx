import type { Locale } from '@/i18n';
import { Database, Globe, Network as Hub, Route, Server } from 'lucide-react';
import { useState } from 'react';
import { createTranslator } from '@/i18n';
import { LabButton, LabFrame } from '../LocalFirstCrdtPost/LabFrame';
import { messages } from './messages';
import source from './network.tf?raw';

const steps = ['VPC', 'ALB', 'Host', 'ECS', 'RDS'];
const sections = source.trim().split(/^# --- \w+\n/m);
type Scenario = 'ok' | 'host' | 'db';

function Diagram({ step, result }: { step: number; result: Scenario | null }) {
  const hostFailed = result === 'host';
  const dbFailed = result === 'db';
  const trace = hostFailed
    ? 'M160 36V114'
    : `M160 36V114M160 152V169M160 204V214H85V235M85 279V302H160V${dbFailed ? '319' : '340'}`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 399"
      className="mx-auto block w-full max-w-[360px] font-mono text-[11px]"
    >
      <rect
        x="3"
        y="53"
        width="314"
        height="342"
        rx="18"
        strokeDasharray="5 3"
        className="fill-violet-500/5 stroke-violet-400"
      />
      <text x="17" y="75" className="fill-violet-700 font-bold dark:fill-violet-300">
        VPC
      </text>
      <text x="303" y="75" textAnchor="end" className="fill-muted-foreground">
        shared
      </text>
      {[13, 163].map((x, i) => (
        <g key={x}>
          <rect
            x={x}
            y="84"
            width="144"
            height="300"
            rx="12"
            className="fill-sky-500/5 stroke-sky-500/25"
          />
          <text x={x + 72} y="101" textAnchor="middle" className="fill-muted-foreground">
            {i ? 'AZ B' : 'AZ A'}
          </text>
          {[
            { layer: 'ALB', y: 114, until: 1 },
            { layer: 'App', y: 235, until: 3 },
            { layer: 'DB', y: 335, until: 4 },
          ].map(
            ({ layer, y, until }) =>
              step < until && (
                <g key={layer}>
                  <rect
                    x={x + 10}
                    y={y}
                    width="124"
                    height="44"
                    rx="9"
                    className="fill-card/60 stroke-muted-foreground/50"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={x + 72}
                    y={y + 26}
                    textAnchor="middle"
                    className="fill-muted-foreground"
                  >
                    {`${layer} subnet ${i ? 'B' : 'A'}`}
                  </text>
                </g>
              ),
          )}
        </g>
      ))}
      <rect x="76" y="2" width="168" height="33" rx="16" className="fill-muted stroke-border" />
      <Globe x="90" y="10" width="16" height="16" />
      <text x="117" y="23" className="fill-foreground font-semibold">
        CloudFront
      </text>
      {step === 0 && (
        <g textAnchor="middle" className="fill-muted-foreground">
          <text x="160" y="197">
            data.aws_vpc.shared
          </text>
        </g>
      )}
      {step >= 1 && (
        <g>
          <path d="M160 35V114" className="stroke-sky-500" strokeWidth="2" />
          <text x="172" y="51" className="fill-muted-foreground">
            HTTPS 443
          </text>
          <rect x="48" y="114" width="224" height="38" rx="9" className="fill-card stroke-sky-500" />
          <Hub x="63" y="123" width="19" height="19" className="text-sky-500" />
          <text x="96" y="137" className="fill-foreground font-semibold">
            ALB · internal
          </text>
          {step === 1 && (
            <text x="160" y="182" textAnchor="middle" className="fill-muted-foreground">
              default → 404
            </text>
          )}
        </g>
      )}
      {step >= 2 && (
        <g>
          <path d="M160 152V169" className="stroke-sky-500" strokeWidth="2" />
          <rect x="48" y="169" width="224" height="35" rx="8" className="fill-card stroke-violet-400" />
          <Route x="63" y="178" width="17" height="17" className="text-violet-500" />
          <text x="91" y="191" className="fill-foreground">
            api.example.com → IP
          </text>
        </g>
      )}
      {step >= 3 && (
        <g>
          <path
            d="M160 204V214H85V235M160 214H235V235"
            fill="none"
            strokeWidth="2"
            className="stroke-emerald-500"
          />
          <text x="160" y="230" textAnchor="middle" className="fill-muted-foreground">
            HTTP 8080
          </text>
          {[23, 173].map((x, i) => (
            <g key={x}>
              <rect
                x={x}
                y="235"
                width="124"
                height="44"
                rx="9"
                className="fill-card stroke-emerald-500"
              />
              <Server x={x + 9} y="248" width="18" height="18" className="text-emerald-500" />
              <text x={x + 36} y="253" className="fill-foreground font-semibold">
                ECS task
                {' '}
                {i + 1}
              </text>
              <text x={x + 36} y="268" className="fill-muted-foreground">
                Fargate
              </text>
            </g>
          ))}
        </g>
      )}
      {step >= 4 && (
        <g>
          <path
            d="M85 279V302H235V279M160 302V340"
            fill="none"
            strokeWidth="2"
            className="stroke-amber-500"
          />
          <text x="172" y="323" className="fill-muted-foreground">
            TCP 5432
          </text>
          <rect x="48" y="340" width="224" height="38" rx="9" className="fill-card stroke-amber-500" />
          <Database x="63" y="349" width="19" height="19" className="text-amber-500" />
          <text x="95" y="363" className="fill-foreground font-semibold">
            RDS · PostgreSQL
          </text>
        </g>
      )}
      {result && (
        <g>
          <path
            d={trace}
            fill="none"
            strokeWidth="3"
            strokeDasharray="4 6"
            className={
              result === 'ok' ? 'stroke-emerald-600 dark:stroke-emerald-300' : 'stroke-rose-500'
            }
          >
            <animate
              className="motion-reduce:hidden"
              attributeName="stroke-dashoffset"
              from="20"
              to="0"
              dur=".8s"
              repeatCount="indefinite"
            />
          </path>
          {result !== 'ok' && (
            <g transform={`translate(160 ${hostFailed ? 114 : 319})`}>
              <circle r="10" fill="#be123c" />
              <path d="M-4 -4L4 4M4 -4L-4 4" stroke="white" strokeWidth="2" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

export function Network({ locale }: { locale: Locale }) {
  const t = createTranslator(locale, messages);
  const [step, setStep] = useState(0);
  const [scenario, setScenario] = useState<Scenario>('ok');
  const [result, setResult] = useState<Scenario | null>(null);
  const [all, setAll] = useState(false);
  const pattern = [
    /./,
    /internal +|subnets +|certificate_arn +/,
    /target_type +|values +|target_group_arn +/,
    /desired_count +|container_port +|depends_on +/,
    /engine +|publicly_accessible +|db_subnet_group_name +/,
  ][step];
  const excerpt = sections[step + 1]
    .split('\n')
    .filter((line) => pattern.test(line))
    .join('\n');
  const notes = [
    t(
      'infra-lab.vpc',
      'Look up an existing VPC by ID. A and B are availability zones with subnets ready for the ALB, app and database.',
    ),
    t(
      'infra-lab.alb',
      'The internal ALB spans both zones. Its HTTPS listener accepts CloudFront traffic on 443. Only the default 404 action exists so far.',
    ),
    t(
      'infra-lab.route',
      'Route api.example.com to the API target group. With no registered tasks this route returns 503.',
    ),
    t(
      'infra-lab.ecs',
      'ECS maintains two tasks and registers their IPs. The ALB checks /health on port 8080. Database features are still pending.',
    ),
    t(
      'infra-lab.rds',
      'Allow TCP 5432 from the app to the database. Assume the app has credentials and send a read request.',
    ),
  ];
  const outcomes = {
    ok: t(
      'infra-lab.success',
      '200 · The ALB selected one task. The app returned the PostgreSQL result.',
    ),
    host: t(
      'infra-lab.nomatch',
      '404 · The ALB default action ran. The host did not match, so no task saw the request.',
    ),
    db: t(
      'infra-lab.timeout',
      'Connection timeout · The task received the request. Check the source in the database inbound rule.',
    ),
  };
  const select = (n: number) => {
    setStep(n);
    setScenario('ok');
    setResult(null);
    setAll(false);
  };
  return (
    <LabFrame
      locale={locale}
      badge="05"
      title={t('infra-lab.builder', 'Build an AWS stack')}
      hint={t('infra-lab.model', 'Browser simulation')}
      testId="tf-network-lab"
      onReset={() => select(0)}
      stage={(
        <div>
          <div className="mb-3 grid grid-cols-5 gap-1">
            {steps.map((name, i) => (
              <button
                key={name}
                type="button"
                data-testid={`tf-network-step-${i}`}
                onClick={() => select(i)}
                aria-pressed={step === i}
                className={`min-h-11 rounded-md border text-xs font-semibold ${i === step ? 'border-emerald-700 bg-emerald-700 text-white' : i < step ? 'border-emerald-500/70 bg-emerald-500/10' : 'border-border bg-muted'}`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="grid items-center gap-3 md:grid-cols-2">
            <Diagram step={step} result={result} />
            <div className="min-w-0 space-y-3">
              <div aria-live="polite">
                <div className="mb-1 font-mono text-xs text-muted-foreground">
                  0
                  {step + 1}
                  {' '}
                  / 05 ·
                  {' '}
                  {steps[step]}
                </div>
                <div className="text-sm leading-relaxed">{notes[step]}</div>
              </div>
              <div className="whitespace-pre-wrap rounded-lg bg-slate-950 p-3 font-mono text-xs leading-relaxed text-emerald-200 [overflow-wrap:anywhere]">
                {excerpt}
              </div>
              {step === 4 && (
                <div className="grid gap-2">
                  <select
                    data-testid="tf-scenario-select"
                    aria-label={t('infra-lab.case', 'Request scenario')}
                    className="min-h-11 w-full rounded-md border border-border bg-background px-2 text-sm"
                    value={scenario}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === 'host' || value === 'db' || value === 'ok') {
                        setScenario(value);
                        setResult(null);
                      }
                    }}
                  >
                    <option value="ok">{t('infra-lab.normal', 'Valid request')}</option>
                    <option value="host">{t('infra-lab.badhost', 'Host mismatch')}</option>
                    <option value="db">{t('infra-lab.blocked', 'Block DB ingress')}</option>
                  </select>
                  <div
                    role="status"
                    className={`rounded-md p-2 text-sm ${result && result !== 'ok' ? 'bg-rose-500/10' : 'bg-muted'}`}
                  >
                    {result
                      ? outcomes[result]
                      : scenario === 'db'
                        ? 'TCP 5432 ×'
                        : `Host: ${scenario === 'host' ? 'other' : 'api'}.example.com`}
                  </div>
                </div>
              )}
            </div>
          </div>
          <details
            key={step}
            className="mt-3 min-w-0 rounded-lg border border-border"
            data-testid="tf-source-panel"
          >
            <summary
              data-testid="tf-source-toggle"
              className="cursor-pointer bg-muted/50 p-3 text-sm font-medium"
            >
              {t('infra-lab.view', 'View Terraform code')}
              {' '}
              {`· ${steps[step]}`}
            </summary>
            <label className="flex min-h-11 items-center gap-2 px-3 text-xs">
              <input
                type="checkbox"
                data-testid="tf-source-all"
                className="size-4 accent-emerald-600"
                checked={all}
                onChange={(e) => setAll(e.target.checked)}
              />
              {t('infra-lab.accumulate', 'Include earlier steps and inputs')}
            </label>
            <div
              className="max-h-72 overflow-auto whitespace-pre rounded-b-lg bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100"
              tabIndex={0}
              key={step + String(all)}
              data-testid="tf-source-code"
            >
              {all
                ? sections
                    .slice(0, step + 2)
                    .join('')
                    .trim()
                : sections[step + 1].trim()}
            </div>
          </details>
        </div>
      )}
      controls={(
        <div className="flex flex-wrap justify-end gap-2">
          <LabButton testId="tf-network-prev" onClick={() => select(step - 1)} disabled={step === 0}>
            {t('infra-lab.previous', 'Back')}
          </LabButton>
          {step < 4
            ? (
                <LabButton testId="tf-network-next" variant="primary" onClick={() => select(step + 1)}>
                  +
                  {' '}
                  {step === 1 ? t('infra-lab.rule', 'Listener rule') : steps[step + 1]}
                </LabButton>
              )
            : (
                <LabButton testId="tf-request-send" variant="primary" onClick={() => setResult(scenario)}>
                  {t('infra-lab.send', 'Send read request')}
                </LabButton>
              )}
        </div>
      )}
    />
  );
}
