import { AnimatePresence } from 'motion/react';
import { fill } from '@duncit/earn-meeting';
import { useSurveySections, type SurveyStepProps } from '@duncit/earn-meeting/react';
import { StepFrame } from './StepFrame';
import { SurveyField } from './SurveyField';
import { ERROR, PRIMARY_BUTTON } from './ui';

/**
 * The survey the apps would show for this choice, one section per screen
 * (the same split and the same "first required blank" check the apps' stepper
 * runs, from @duncit/utils). The server checks the answers again.
 */
export function SurveyStep({ survey, answers, onAnswers, onContinue, onBack, copy }: Readonly<SurveyStepProps>) {
  const { section, index, next, back, missing, answered, blankLabel } = useSurveySections(survey, answers, copy, onContinue, onBack);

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
                answered(qid);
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
