import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Radio, RadioGroup, TextField } from '@mui/material';
import { crmSurveyAnswer, crmToggleSurveyOption, type CrmSurveyAnswers, type CrmSurveyFieldAnswer } from '@duncit/utils';
import type { BookingCopy, SurveyQuestion } from '@duncit/earn-meeting';

interface Props {
  question: SurveyQuestion;
  answers: CrmSurveyAnswers;
  onChange: (qid: string, answer: CrmSurveyFieldAnswer) => void;
  copy: BookingCopy;
  invalid: boolean;
}

/** One survey question, as the apps' stepper asks it: options as a choice group, free text as a field. */
export function SurveyField({ question, answers, onChange, copy, invalid }: Readonly<Props>) {
  const answer = crmSurveyAnswer(answers, question.qid);
  const id = `q-${question.qid}`;

  if (question.type === 'MCQ') {
    const options = question.options.map((option) => {
      const control = question.multi ? (
        <Checkbox checked={answer.values.includes(option)} onChange={() => onChange(question.qid, crmToggleSurveyOption(answer, option))} />
      ) : (
        <Radio value={option} />
      );
      return <FormControlLabel key={option} value={option} control={control} label={option} />;
    });
    return (
      <FormControl component="fieldset" error={invalid} required={question.required}>
        <FormLabel component="legend">{question.label}</FormLabel>
        {question.help ? <FormHelperText sx={{ mx: 0 }}>{question.help}</FormHelperText> : null}
        <FormHelperText sx={{ mx: 0 }}>{question.multi ? copy.chooseMany : copy.chooseOne}</FormHelperText>
        {question.multi ? (
          <FormGroup>{options}</FormGroup>
        ) : (
          <RadioGroup name={id} value={answer.value} onChange={(event) => onChange(question.qid, { value: event.target.value, values: [] })}>
            {options}
          </RadioGroup>
        )}
      </FormControl>
    );
  }

  const textarea = question.type === 'TEXTAREA';
  return (
    <TextField
      id={id}
      fullWidth
      label={question.label}
      required={question.required}
      error={invalid}
      helperText={question.help ?? undefined}
      placeholder={copy.answerPlaceholder}
      value={answer.value}
      multiline={textarea}
      minRows={textarea ? 4 : undefined}
      slotProps={{ htmlInput: { maxLength: textarea ? 2000 : 500 } }}
      onChange={(event) => onChange(question.qid, { value: event.target.value, values: [] })}
    />
  );
}
