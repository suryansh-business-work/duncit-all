import { Alert, Box, Stack } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { fill } from '@duncit/earn-meeting';
import { useSurveySections, type SurveyStepProps } from '@duncit/earn-meeting/react';
import { StepFrame } from './StepFrame';
import { SurveyField } from './SurveyField';

/**
 * The survey the apps would show for this choice, one section per screen (the
 * same split and "first required blank" check the apps' stepper runs, from
 * @duncit/utils). The server checks the answers again.
 */
export function SurveyStep({ survey, answers, onAnswers, onContinue, onBack, copy }: Readonly<SurveyStepProps>) {
  const { section, index, next, back, missing, answered, blankLabel } = useSurveySections(survey, answers, copy, onContinue, onBack);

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
              answered(qid);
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
