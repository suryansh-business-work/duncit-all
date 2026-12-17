import { CircularProgress, Stack } from '@mui/material';
import { useFloorCopy } from './copy';

/** A spinner a screen reader announces as loading. */
export default function Busy({ testId }: Readonly<{ testId: string }>) {
  const { t } = useFloorCopy();
  return (
    <Stack sx={{ alignItems: 'center', py: 4 }} role="status" data-testid={`${testId}-loading`}>
      <CircularProgress size={24} aria-label={t('venueSmartFloor.loading')} />
    </Stack>
  );
}
