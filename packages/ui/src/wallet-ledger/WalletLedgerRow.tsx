import type { ReactNode } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import type { LedgerRowView } from '@duncit/utils';

export interface WalletLedgerRowProps {
  /** `walletTransactionView` / `walletWithdrawalView` of @duncit/utils. */
  view: LedgerRowView;
  testId: string;
  icon?: ReactNode;
  /** Anything the surface adds under the row: payout references, a download. */
  children?: ReactNode;
}

const ID_SX = { color: 'text.secondary', display: 'block', wordBreak: 'break-all', userSelect: 'text' } as const;

/**
 * One wallet transaction or withdrawal: what it is, when, how much and where it
 * stands, then each recorded figure and its reference id. mWeb and the partner
 * console draw the same row; the native app has its twin.
 */
export function WalletLedgerRow({ view, testId, icon, children }: Readonly<WalletLedgerRowProps>) {
  return (
    <Box data-testid={testId} sx={{ py: 1.5, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
        {icon}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
            {view.title}
          </Typography>
          {view.subtitle ? (
            <Typography variant="caption" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
              {view.subtitle}
            </Typography>
          ) : null}
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {view.when}
          </Typography>
        </Box>
        <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, color: view.credit ? 'success.main' : 'text.primary' }}>
            {view.amount}
          </Typography>
          {view.status ? <Chip size="small" color={view.status.tone} label={view.status.label} /> : null}
        </Stack>
      </Stack>
      {view.lines.length > 0 ? (
        <Stack spacing={0.25} sx={{ mt: 1 }} data-testid={`${testId}-lines`}>
          {view.lines.map((line) => (
            <Stack key={line.id} direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {line.label}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: line.id === 'net' ? 700 : 400, textAlign: 'right' }}>
                {line.value}
              </Typography>
            </Stack>
          ))}
        </Stack>
      ) : null}
      {view.notes.map((note) => (
        <Typography key={note} variant="caption" sx={{ color: 'warning.main', display: 'block', mt: 0.5 }}>
          {note}
        </Typography>
      ))}
      {view.reference ? (
        <Typography variant="caption" sx={{ ...ID_SX, mt: 0.5 }} data-testid={`${testId}-reference`}>
          {view.reference}
        </Typography>
      ) : null}
      {children}
    </Box>
  );
}
