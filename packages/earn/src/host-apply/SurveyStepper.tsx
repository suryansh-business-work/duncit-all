import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction, useHasPinnedBar } from '@duncit/ui/pinned-action';
import type { EarnTranslate } from '../labels';
import { StepProgressBar } from './StepProgressBar';
import { SurveyQuestionField, type FieldAnswer } from './SurveyQuestionField';
import { splitSections } from './surveySections';
import type { ActiveSurvey } from './queries';
import { useStepChange } from './useStepChange';

export interface SurveyAnswerInput {
  qid: string;
  value?: string | null;
  values?: string[];
}

export type SurveyAnswerState = Record<string, FieldAnswer>;

export interface SurveyStepperProps {
  survey: ActiveSurvey;
  submitting: boolean;
  onSubmit: (answers: SurveyAnswerInput[]) => void;
  /** The surface's translator (mWeb's, or the portal's with `mweb.*` layered in). */
  t: EarnTranslate;
  submitLabel?: string;
  /** Called when Next / Back opens another section — the surface scrolls to the top. */
  onStepChange?: () => void;
  // Optionally hand answer ownership to the parent so an in-progress survey
  // survives a Back navigation (the page unmounts, the draft cache keeps them).
  // Falls back to internal state when omitted.
  answers?: SurveyAnswerState;
  setAnswers?: Dispatch<SetStateAction<SurveyAnswerState>>;
}

/** Section-stepped survey — one step per SECTION; final step calls onSubmit. */
export function SurveyStepper({
  survey,
  submitting,
  onSubmit,
  t,
  submitLabel,
  onStepChange,
  answers: answersProp,
  setAnswers: setAnswersProp,
}: Readonly<SurveyStepperProps>) {
  const submitLabelText = submitLabel ?? t('mweb.common.continue');
  const sections = useMemo(() => splitSections(survey.questions, survey.title || 'Survey'), [survey]);
  const [localAnswers, setLocalAnswers] = useState<SurveyAnswerState>({});
  const answers = answersProp ?? localAnswers;
  const setAnswers = setAnswersProp ?? setLocalAnswers;
  const [step, setStep] = useState(0);
  // Each section is a page of its own: Next / Back opens it at the top.
  useStepChange(step, onStepChange);
  const [error, setError] = useState<string | null>(null);
  // On a pinned bar Back is the soft, narrow half; a console keeps two equal buttons.
  const pinned = useHasPinnedBar();

  const get = (qid: string): FieldAnswer => answers[qid] ?? { value: '', values: [] };
  const set = (qid: string, patch: Partial<FieldAnswer>) => setAnswers((a) => ({ ...a, [qid]: { ...get(qid), ...patch } }));

  const validate = (idx: number) => {
    for (const q of sections[idx].questions) {
      if (!q.required) continue;
      const a = get(q.qid);
      const filled = q.type === 'MCQ' && q.multi ? a.values.length > 0 : a.value.trim() !== '';
      if (!filled) { setError(`This field is required: ${q.label}`); return false; }
    }
    setError(null);
    return true;
  };

  const isLast = step >= sections.length - 1;
  const next = () => { if (validate(step)) setStep((s) => Math.min(s + 1, sections.length - 1)); };
  const submit = () => {
    if (!validate(step)) return;
    const payload: SurveyAnswerInput[] = sections
      .flatMap((s) => s.questions)
      .map((q) => (q.type === 'MCQ' && q.multi ? { qid: q.qid, values: get(q.qid).values } : { qid: q.qid, value: get(q.qid).value }));
    onSubmit(payload);
  };

  if (sections.length === 0) {
    return (
      <PinnedAction testId="survey-stepper-bar">
        <DuncitButton variant="contained" size="large" fullWidth onClick={() => onSubmit([])} disabled={submitting} data-testid="primary-action">{submitLabelText}</DuncitButton>
      </PinnedAction>
    );
  }
  const active = sections[step];

  return (
    <Stack spacing={2} data-testid="survey-stepper">
      {sections.length > 1 && (
        <StepProgressBar steps={sections.map((s) => s.title)} current={step + 1} label={active.title} />
      )}
      <Stack spacing={2}>
        <Typography sx={{ fontSize: 17, fontWeight: 600 }}>{active.title}</Typography>
        {active.help && <Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{active.help}</Typography>}
        {active.questions.map((q) => (
          <SurveyQuestionField key={q.qid} question={q} answer={get(q.qid)} onChange={(patch) => set(q.qid, patch)} />
        ))}
      </Stack>
      <PinnedAction testId="survey-stepper-bar">
        {error && <Alert severity="warning" data-testid="survey-stepper-error">{error}</Alert>}
        <Stack direction="row" spacing={1.5}>
          <Box sx={{ flex: 1, display: 'flex' }}>
            <DuncitButton
              variant={pinned ? 'text' : 'outlined'}
              color="inherit"
              size="large"
              fullWidth
              disabled={step === 0 || submitting}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              sx={pinned ? { bgcolor: 'var(--duncit-soft, transparent)' } : undefined}
              data-testid="survey-back"
            >
              {t('mweb.common.back')}
            </DuncitButton>
          </Box>
          <Box sx={{ flex: pinned ? 2 : 1, display: 'flex' }}>
            {isLast ? (
              <DuncitButton variant="contained" size="large" fullWidth onClick={submit} disabled={submitting} data-testid="primary-action">{submitting ? 'Submitting…' : submitLabelText}</DuncitButton>
            ) : (
              <DuncitButton variant="contained" size="large" fullWidth onClick={next} disabled={submitting} data-testid="primary-action">Next</DuncitButton>
            )}
          </Box>
        </Stack>
      </PinnedAction>
    </Stack>
  );
}
