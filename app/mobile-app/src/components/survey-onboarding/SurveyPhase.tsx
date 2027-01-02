import { useMemo, useState, type ReactNode } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { StepProgressBar } from '@/components/StepProgressBar';
import type { ActiveSurvey, SurveyQuestion } from '@/graphql/onboarding-survey';
import type { Answer } from './useOnboardingFlow';
import { SurveyActions } from './SurveyActions';
import { SurveyQuestionBlock } from './SurveyQuestionBlock';
import { SurveyStepButtons } from './SurveyStepButtons';
import { splitSections } from './surveySections';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useScrollTopOnChange } from '@/components/ScreenScroll';

interface Props {
  survey: ActiveSurvey;
  answer: {
    get: (qid: string) => Answer;
    set: (qid: string, patch: Partial<Answer>) => void;
    toggle: (q: SurveyQuestion, opt: string) => void;
  };
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
  footer?: ReactNode;
}

/** Section-stepped survey — one step per SECTION; final step submits. */
export function SurveyPhase({ survey, answer, busy, error, onSubmit, footer }: Readonly<Props>) {
  const sections = useMemo(
    () => splitSections(survey.questions, survey.title || 'Survey'),
    [survey],
  );
  const [step, setStep] = useState(0);
  // Each section is a page of its own: Next / Back opens it at the top.
  useScrollTopOnChange(step);
  const [localError, setLocalError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<string>>(new Set());

  const isFilled = (q: SurveyQuestion) => {
    const a = answer.get(q.qid);
    return q.type === 'MCQ' && q.multi ? a.values.length > 0 : a.value.trim() !== '';
  };

  const validate = (idx: number) => {
    // `idx` is always the clamped current step, so `sections[idx]` is defined;
    // the `?? []` is a TS-narrowing fallback only.
    /* istanbul ignore next */
    const stepQuestions = sections[idx]?.questions ?? [];
    const unanswered = new Set(
      stepQuestions.filter((q) => q.required && !isFilled(q)).map((q) => q.qid),
    );
    setMissing(unanswered);
    if (unanswered.size > 0) {
      setLocalError('Please answer all required questions.');
      return false;
    }
    setLocalError(null);
    return true;
  };

  const isLast = step >= sections.length - 1;
  const idlePrimaryLabel = isLast ? 'Continue' : 'Next';
  const primaryLabel = busy ? 'Saving…' : idlePrimaryLabel;
  const onPrimary = () => {
    if (!validate(step)) return;
    if (isLast) onSubmit();
    else setStep((s) => Math.min(s + 1, sections.length - 1));
  };

  const active = sections[step];
  if (!active) return null;

  return (
    <>
      <RefreshScrollView
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 16,
          gap: 16,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* The bar replaces the old "Step X of N" line; the section names itself below. */}
        {sections.length > 1 && (
          <StepProgressBar
            steps={sections.map((s) => s.title)}
            current={step + 1}
            label={active.title}
          />
        )}
        <YStack gap={4}>
          <Text role="heading" fontSize={17} fontWeight="600" color="$color">
            {active.title}
          </Text>
          {active.help ? (
            <Text fontSize={13} color="$muted">
              {active.help}
            </Text>
          ) : null}
        </YStack>

        {active.questions.map((q) => (
          <SurveyQuestionBlock
            key={q.qid}
            question={q}
            answer={answer.get(q.qid)}
            onChange={(patch) => answer.set(q.qid, patch)}
            onToggle={(opt) => answer.toggle(q, opt)}
            missing={missing.has(q.qid)}
          />
        ))}

        {footer}
      </RefreshScrollView>
      <SurveyActions testID="survey-stepper-bar">
        {localError || error ? (
          <Text role="alert" color="$danger">
            {localError || error}
          </Text>
        ) : null}
        <SurveyStepButtons
          backTestID="survey-back"
          onBack={step > 0 ? () => setStep((s) => Math.max(0, s - 1)) : undefined}
          label={primaryLabel}
          onPress={onPrimary}
          busy={busy}
        />
      </SurveyActions>
    </>
  );
}
