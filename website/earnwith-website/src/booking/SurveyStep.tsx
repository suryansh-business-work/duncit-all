import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { crmFirstUnanswered, crmSplitSurveySections, type CrmSurveyAnswers } from '@duncit/utils';
import { fill, type BookingCopy } from './copy';
import type { ActiveSurvey } from './operations';
import { StepFrame } from './StepFrame';
import { SurveyField } from './SurveyField';
import { ERROR, PRIMARY_BUTTON } from './ui';

interface Props {
  survey: ActiveSurvey;
  answers: CrmSurveyAnswers;
  onAnswers: (answers: CrmSurveyAnswers) => void;
  onContinue: () => void;
  /** Leaves the survey from its first section. */
  onBack: (() => void) | null;
  copy: BookingCopy;
}

/**
 * The survey the apps would show for this choice, one section per screen
 * (the same split and the same "first required blank" check the apps' stepper
 * runs, from @duncit/utils). The server checks the answers again.
 */
export function SurveyStep({ survey, answers, onAnswers, onContinue, onBack, copy }: Readonly<Props>) {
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

  const back = index > 0 ? () => setIndex(index - 1) : onBack;
  const blankLabel = section.questions.find((q) => q.qid === missing)?.label;

  return (
    <AnimatePresence mode="wait">
      <StepFrame key={index} heading={section.title} text={section.help ?? survey.title} onBack={back} backLabel={copy.back}>
        <div className="grid gap-6">
          {section.questions.map((question) => (
            <SurveyField
              key={question.qid}
              question={question}
              answers={answers}
              copy={copy}
              invalid={question.qid === missing}
              onChange={(qid, answer) => {
                if (qid === missing) setMissing(null);
                onAnswers({ ...answers, [qid]: answer });
              }}
            />
          ))}
          {blankLabel ? (
            <p role="alert" className={ERROR}>
              {fill(copy.required, { label: blankLabel })}
            </p>
          ) : null}
          <div>
            <button type="button" className={PRIMARY_BUTTON} onClick={next}>
              {copy.continue}
              <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </button>
          </div>
        </div>
      </StepFrame>
    </AnimatePresence>
  );
}
