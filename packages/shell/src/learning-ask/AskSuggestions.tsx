import { Chip, Stack } from '@mui/material';

interface Props {
  /** Names the group for screen readers. */
  label: string;
  suggestions: readonly string[];
  disabled: boolean;
  onPick: (question: string) => void;
}

/** Questions to ask with one tap: the starters, or the follow-ups of the last answer. */
export default function AskSuggestions({ label, suggestions, disabled, onPick }: Readonly<Props>) {
  return (
    <Stack role="group" aria-label={label} direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {suggestions.map((question, index) => (
        <Chip
          key={`${question}-${index}`}
          label={question}
          variant="outlined"
          color="primary"
          disabled={disabled}
          onClick={() => onPick(question)}
          sx={{ height: 'auto', maxWidth: '100%', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.75 } }}
        />
      ))}
    </Stack>
  );
}
