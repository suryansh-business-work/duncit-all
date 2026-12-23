import type { ReactNode } from 'react';
import { Box, Card, Skeleton, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useFloorCopy } from '../common/copy';

interface Props {
  icon: ReactNode;
  label: string;
  /** What to show; absent while the first answer is on its way. */
  value?: string;
  /** The read failed: the tile says so and offers Try again. */
  failed?: boolean;
  onRetry: () => void;
  testId: string;
}

/** One figure on the Live Desk's top row: its icon, its name and its value, or the spinner or failure standing in for it. */
export default function KpiTile({ icon, label, value, failed, onRetry, testId }: Readonly<Props>) {
  const { t } = useFloorCopy();
  let body: ReactNode = <Skeleton width={80} height={40} data-testid={`${testId}-loading`} />;
  if (failed) {
    body = (
      <DuncitButton size="small" color="error" onClick={onRetry} data-testid={`${testId}-retry`}>
        {t('venueSmartFloor.retry')}
      </DuncitButton>
    );
  } else if (value !== undefined) {
    body = (
      <Typography variant="h4" component="p" sx={{ fontWeight: 800 }} data-testid={`${testId}-value`}>
        {value}
      </Typography>
    );
  }
  return (
    <Card variant="outlined" sx={{ flex: '1 1 200px' }} data-testid={testId}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', p: 2 }}>
        <Box aria-hidden sx={{ display: 'flex', color: 'primary.main', '& svg': { fontSize: 36 } }}>
          {icon}
        </Box>
        <Box>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
          {body}
        </Box>
      </Stack>
    </Card>
  );
}
