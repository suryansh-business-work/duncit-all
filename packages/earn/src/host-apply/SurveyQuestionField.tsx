import { Checkbox, FormControl, FormControlLabel, FormGroup, Radio, RadioGroup, TextField, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { radii } from '@duncit/auth-tokens';
import type { SurveyQuestion } from './queries';

export interface FieldAnswer {
  value: string;
  values: string[];
}

interface Props {
  question: SurveyQuestion;
  answer: FieldAnswer;
  onChange: (patch: Partial<FieldAnswer>) => void;
}

/**
 * At phone width each option is the app's card: the chosen one outlined in the
 * brand colour with its control in green on the right. The control stays in the
 * page (only see-through while unticked), so the keyboard still reaches it.
 */
const optionSx = (theme: Theme) => ({
  [theme.breakpoints.down('sm')]: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    m: 0,
    mb: 1,
    pl: 2,
    pr: 1,
    py: 0.5,
    border: 2,
    borderColor: 'divider',
    borderRadius: `${radii.lg}px`,
    bgcolor: 'background.paper',
    '&:has(.Mui-checked)': { borderColor: 'primary.main' },
    '&:has(:focus-visible)': { outline: '2px solid', outlineColor: 'primary.main' },
    '& .MuiRadio-root, & .MuiCheckbox-root': { opacity: 0 },
    '& .MuiRadio-root.Mui-checked, & .MuiCheckbox-root.Mui-checked': { opacity: 1, color: 'success.main' },
  },
});

/** Renders a single survey question input (TEXT / TEXTAREA / MCQ single|multi). */
export function SurveyQuestionField({ question: q, answer, onChange }: Readonly<Props>) {
  const toggle = (opt: string) => {
    const cur = answer.values;
    onChange({ values: cur.includes(opt) ? cur.filter((v) => v !== opt) : [...cur, opt] });
  };

  const inputTestId = `q-${q.qid}-input`;
  return (
    <FormControl component="fieldset" fullWidth data-testid={`survey-question-${q.qid}`}>
      <Typography
        variant="body2"
        sx={{
          fontWeight: 600,
          mb: 0.5
        }}>{q.label}{q.required ? ' *' : ''}</Typography>
      {q.help && <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          mb: 0.5
        }}>{q.help}</Typography>}
      {q.type === 'TEXT' && (
        <TextField
          size="small"
          value={answer.value}
          onChange={(e) => onChange({ value: e.target.value })}
          fullWidth
          data-testid={`q-${q.qid}`}
          slotProps={{ htmlInput: { 'data-testid': inputTestId } }}
        />
      )}
      {q.type === 'TEXTAREA' && (
        <TextField
          size="small"
          value={answer.value}
          onChange={(e) => onChange({ value: e.target.value })}
          fullWidth
          multiline
          minRows={3}
          data-testid={`q-${q.qid}`}
          slotProps={{ htmlInput: { 'data-testid': inputTestId } }}
        />
      )}
      {q.type === 'MCQ' && q.multi && (
        <FormGroup>
          {q.options.map((opt) => (
            <FormControlLabel key={opt} sx={optionSx} control={<Checkbox checked={answer.values.includes(opt)} onChange={() => toggle(opt)} data-testid={`opt-${q.qid}-${opt}`} />} label={opt} />
          ))}
        </FormGroup>
      )}
      {q.type === 'MCQ' && !q.multi && (
        <RadioGroup value={answer.value} onChange={(e) => onChange({ value: e.target.value })}>
          {q.options.map((opt) => <FormControlLabel key={opt} sx={optionSx} value={opt} control={<Radio data-testid={`opt-${q.qid}-${opt}`} />} label={opt} />)}
        </RadioGroup>
      )}
    </FormControl>
  );
}
