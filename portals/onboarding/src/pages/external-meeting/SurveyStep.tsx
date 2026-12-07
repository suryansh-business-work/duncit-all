import { useState } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { crmFirstUnanswered, crmSplitSurveySections, type CrmSurveyAnswers } from '@duncit/utils';
import { fill, type ActiveSurvey, type BookingCopy } from '@duncit/earn-meeting';
import { StepFrame } from './StepFrame';
import { SurveyField } from './SurveyField';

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
 * The survey the apps would show for this choice, one section per screen (the
 * same split and "first required blank" check the apps' stepper runs, from
 * @duncit/utils). The server checks the answers again.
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
    <StepFrame key={index} heading={section.title} text={section.help ?? survey.title} onBack={back} backLabel={copy.back}>
      <Stack spacing={3}>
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
        {blankLabel ? <Alert severity="error">{fill(copy.required, { label: blankLabel })}</Alert> : null}
        <Box>
          <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} onClick={next}>
            {copy.continue}
          </DuncitButton>
        </Box>
      </Stack>
    </StepFrame>
  );
}
