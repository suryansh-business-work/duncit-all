import { useState } from 'react';
import { crmFirstUnanswered, crmSplitSurveySections, type CrmSurveyAnswers } from '@duncit/utils';
import type { BookingCopy } from '../copy';
import type { ActiveSurvey } from '../operations';

/**
 * The survey one section per screen — the same split and "first required
 * blank" check the apps' stepper runs, from @duncit/utils. Continue stops on
 * the first required blank; Back leaves the survey from its first section.
 * The server checks the answers again.
 */
export function useSurveySections(survey: ActiveSurvey, answers: CrmSurveyAnswers, copy: BookingCopy, onContinue: () => void, onBack: (() => void) | null) {
  const sections = crmSplitSurveySections(survey.questions, copy.surveyFallbackTitle);
  const [index, setIndex] = useState(0);
  const [missing, setMissing] = useState<string | null>(null);
  const section = sections[index];

  const next = () => {
    const blank = crmFirstUnanswered(section.questions, answers);
    if (blank) {
      setMissing(blank.qid);
      return;
    }
    setMissing(null);
    if (index < sections.length - 1) setIndex(index + 1);
    else onContinue();
  };

  /** An answer was typed: a question flagged as blank stops being flagged. */
  const answered = (qid: string) => {
    if (qid === missing) setMissing(null);
  };

  return {
    section,
    index,
    next,
    back: index > 0 ? () => setIndex(index - 1) : onBack,
    missing,
    answered,
    blankLabel: section.questions.find((q) => q.qid === missing)?.label,
  };
}
