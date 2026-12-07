import { Alert, Box, Paper, Stack, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { useSlotPicker, type SlotStepProps } from '@duncit/earn-meeting/react';
import { LoadState } from './LoadState';

/** A pressable card: filled when picked, outlined otherwise. */
const choice = (pressed: boolean) => ({ variant: pressed ? ('contained' as const) : ('outlined' as const), 'aria-pressed': pressed });

/** A day, then a time on it — the onboarding team's open 30-minute slots, the same ones the apps offer. */
export function SlotStep({ graphqlUrl, kind, value, notice, onPick, copy }: Readonly<SlotStepProps>) {
  const { query, days, day, picked, error, pickDay, pickSlot, submit } = useSlotPicker(graphqlUrl, kind, value, copy, onPick);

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

  return (
    <Stack spacing={2.5}>
      {notice ? <Alert severity="warning">{notice}</Alert> : null}
      <Stack direction="row" spacing={1} role="group" aria-label={copy.slotHeading} sx={{ overflowX: 'auto', pb: 0.5 }}>
        {days.map((d) => (
          <DuncitButton key={d.key} {...choice(d.key === day.key)} disabled={!d.open} sx={{ flexShrink: 0 }} onClick={() => pickDay(d.key)}>
            {d.label}
          </DuncitButton>
        ))}
      </Stack>
      <Box role="group" aria-label={day.label} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' } }}>
        {day.slots.map((slot) => (
          <DuncitButton key={slot.start_at} {...choice(slot.start_at === picked)} disabled={!slot.available} onClick={() => pickSlot(slot.start_at)}>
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
