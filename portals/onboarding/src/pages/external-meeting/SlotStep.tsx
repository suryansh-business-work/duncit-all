import { useMemo, useState } from 'react';
import { Alert, Box, Paper, Stack, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { groupSlotsByDay, isSlotFree, MEETING_SLOTS, visibleDay, type BookingCopy, type MeetingKind, type MeetingSlot } from '@duncit/earn-meeting';
import { useGqlQuery } from '@duncit/earn-meeting/react';
import { LoadState } from './LoadState';

interface Props {
  graphqlUrl: string;
  kind: MeetingKind;
  value: string;
  /** Shown above the grid when the last pick was taken by someone else meanwhile. */
  notice: string | null;
  onPick: (startAt: string) => void;
  copy: BookingCopy;
}

/** A pressable card: filled when picked, outlined otherwise. */
const choice = (pressed: boolean) => ({ variant: pressed ? ('contained' as const) : ('outlined' as const), 'aria-pressed': pressed });

/** A day, then a time on it — the onboarding team's open 30-minute slots, the same ones the apps offer. */
export function SlotStep({ graphqlUrl, kind, value, notice, onPick, copy }: Readonly<Props>) {
  const query = useGqlQuery<{ meetingSlots: MeetingSlot[] }>(graphqlUrl, MEETING_SLOTS, { kind }, true, copy.loadFailed);
  const days = useMemo(() => groupSlotsByDay(query.data?.meetingSlots ?? []), [query.data]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [picked, setPicked] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const day = visibleDay(days, dayKey);

  if (query.loading || query.error) {
    return <LoadState loading={query.loading} error={query.error} onRetry={query.reload} loadingLabel={copy.loading} retryLabel={copy.retry} />;
  }
  if (!day) {
    return (
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography sx={{ color: 'text.secondary' }}>{copy.noSlots}</Typography>
      </Paper>
    );
  }

  const submit = () => {
    if (isSlotFree(days, picked)) onPick(picked);
    else setError(copy.pickSlot);
  };

  return (
    <Stack spacing={2.5}>
      {notice ? <Alert severity="warning">{notice}</Alert> : null}
      <Stack direction="row" spacing={1} role="group" aria-label={copy.slotHeading} sx={{ overflowX: 'auto', pb: 0.5 }}>
        {days.map((d) => (
          <DuncitButton
            key={d.key}
            {...choice(d.key === day.key)}
            disabled={!d.open}
            sx={{ flexShrink: 0 }}
            onClick={() => {
              setDayKey(d.key);
              setError(null);
            }}
          >
            {d.label}
          </DuncitButton>
        ))}
      </Stack>
      <Box role="group" aria-label={day.label} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' } }}>
        {day.slots.map((slot) => (
          <DuncitButton
            key={slot.start_at}
            {...choice(slot.start_at === picked)}
            disabled={!slot.available}
            onClick={() => {
              setPicked(slot.start_at);
              setError(null);
            }}
          >
            {slot.label}
          </DuncitButton>
        ))}
      </Box>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Box>
        <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} onClick={submit}>
          {copy.continue}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
