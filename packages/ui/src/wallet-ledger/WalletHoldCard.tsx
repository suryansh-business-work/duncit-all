import { Alert, Card, Stack, Typography } from '@mui/material';
import type { WalletHoldView } from '@duncit/utils';

export interface WalletHoldCardProps {
  /** `walletHoldView` of @duncit/utils. */
  view: WalletHoldView;
  title: string;
  testId: string;
}

/**
 * What is not in the available balance and why, whether there is a verified
 * account to pay, and when a request is paid.
 */
export function WalletHoldCard({ view, title, testId }: Readonly<WalletHoldCardProps>) {
  return (
    <Card variant="outlined" sx={{ p: 2 }} data-testid={testId}>
      <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
        {title}
      </Typography>
      <Stack spacing={1.5}>
        {view.held.map((row) => (
          <Stack key={row.id} data-testid={`${testId}-${row.id}`}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">{row.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {row.value}
              </Typography>
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {row.why}
            </Typography>
          </Stack>
        ))}
        {view.account ? (
          <Alert severity={view.account.ok ? 'success' : 'warning'} data-testid={`${testId}-account`}>
            {view.account.text}
          </Alert>
        ) : null}
        {view.notes.map((note) => (
          <Typography key={note} variant="caption" sx={{ color: 'text.secondary' }}>
            {note}
          </Typography>
        ))}
      </Stack>
    </Card>
  );
}
