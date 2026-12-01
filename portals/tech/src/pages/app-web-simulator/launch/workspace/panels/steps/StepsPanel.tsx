import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SimulatorStepInput, SimulatorStepResult } from '@duncit/gql-types';
import { STEP_ACTION_KEY } from '../../../../scenarios/labels';
import { labelOf } from '../../../../shared/labels';
import type { Steps } from '../../useSteps';
import ResultLines from '../ResultLines';
import { StepForm } from './step';

/** The most the server runs in one go. */
export const MAX_STEPS = 40;

/** A step of the list, with an identity that survives another one being removed. */
export interface DraftStep {
  id: number;
  step: SimulatorStepInput;
}

/** What a step is about, in one line: the element, the value, the direction. */
export function stepDetail({ target, url, key, value, direction }: SimulatorStepInput): string {
  const element = [target?.role, target?.name, target?.test_id, target?.text];
  return [...element, url, key, value, direction].filter(Boolean).join(' · ');
}

interface Props {
  steps: Steps;
  draft: readonly DraftStep[];
  onDraft: (draft: DraftStep[]) => void;
}

/** A few steps written by hand and run in order. */
export default function StepsPanel({ steps, draft, onDraft }: Readonly<Props>) {
  const { t } = useTranslation();
  const { runSteps, running } = steps;
  const [results, setResults] = useState<SimulatorStepResult[]>([]);
  const full = draft.length >= MAX_STEPS;

  const add = (step: SimulatorStepInput) => onDraft([...draft, { id: (draft.at(-1)?.id ?? 0) + 1, step }]);
  const runAll = async () => {
    const answer = await runSteps(draft.map(({ step }) => step));
    setResults(answer ?? []);
  };

  return (
    <Stack spacing={2}>
      {full ? <Typography variant="body2">{t('simulator.steps.full', { vars: { most: String(MAX_STEPS) } })}</Typography> : <StepForm onSubmit={add} />}
      <Stack component="ol" aria-label={t('simulator.steps.list')} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {draft.map(({ id, step }, index) => {
          const line = t('simulator.steps.line', { vars: { number: String(index + 1), action: labelOf(STEP_ACTION_KEY, step.action, t) } });
          return (
            <Stack component="li" key={id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Stack sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2">{line}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
                  {stepDetail(step)}
                </Typography>
              </Stack>
              <DuncitIconButton size="small" aria-label={t('simulator.steps.remove', { vars: { step: line } })} disabled={running} onClick={() => onDraft(draft.filter((other) => other.id !== id))}>
                <DeleteOutlineIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
          );
        })}
      </Stack>
      <Stack direction="row" spacing={1}>
        <DuncitButton variant="contained" loading={running} disabled={draft.length === 0} onClick={runAll}>
          {t('simulator.steps.run')}
        </DuncitButton>
        <DuncitButton disabled={draft.length === 0 || running} onClick={() => onDraft([])}>
          {t('simulator.steps.clear')}
        </DuncitButton>
      </Stack>
      <div role="status">
        <ResultLines lines={results} />
      </div>
    </Stack>
  );
}
