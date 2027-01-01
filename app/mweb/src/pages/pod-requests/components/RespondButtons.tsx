import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  /** Accept / Decline here answer the request; on a slot they answer the slot. */
  acceptLabel: string;
  declineLabel: string;
  busy: boolean;
  onAnswer: (accept: boolean) => void;
  testId: string;
}

/** The receiver's pair of answers, decline first so the positive action closes the row. */
export default function RespondButtons({ acceptLabel, declineLabel, busy, onAnswer, testId }: Readonly<Props>) {
  return (
    <Stack direction="row" spacing={1} data-testid={testId}>
      <DuncitButton
        variant="outlined"
        color="inherit"
        disabled={busy}
        onClick={() => onAnswer(false)}
        data-testid={`${testId}-decline`}
        sx={{ flex: 1 }}
      >
        {declineLabel}
      </DuncitButton>
      <DuncitButton
        variant="contained"
        disabled={busy}
        onClick={() => onAnswer(true)}
        data-testid={`${testId}-accept`}
        sx={{ flex: 1 }}
      >
        {acceptLabel}
      </DuncitButton>
    </Stack>
  );
}
