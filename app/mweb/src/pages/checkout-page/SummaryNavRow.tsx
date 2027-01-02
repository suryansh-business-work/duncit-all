import type { ReactNode } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { spacing } from '@duncit/auth-tokens';

export interface SummaryNavRowProps {
  icon: ReactNode;
  title: string;
  /** What is inside, in one line. */
  subtitle?: string;
  /** Something inside needs fixing: the row turns red and says what. */
  error?: string;
  onClick: () => void;
  testId: string;
}

/** One compact checkout row that opens a sheet. Native twin: components/checkout/SummaryNavRow. */
export default function SummaryNavRow({ icon, title, subtitle, error, onClick, testId }: Readonly<SummaryNavRowProps>) {
  const line = error ?? subtitle;
  return (
    <ButtonBase
      data-testid={testId}
      aria-haspopup="dialog"
      // Not aria-invalid: a refused Pay focuses the first invalid FIELD, never its row.
      data-invalid={error ? true : undefined}
      onClick={onClick}
      sx={(theme) => ({
        width: '100%',
        minHeight: 56,
        py: `${spacing.sm}px`,
        gap: `${spacing.md}px`,
        justifyContent: 'flex-start',
        textAlign: 'left',
        fontFamily: 'inherit',
        '&:focus-visible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: -2 },
      })}
    >
      <Box aria-hidden sx={{ display: 'flex', color: error ? 'error.main' : 'primary.main' }}>
        {icon}
      </Box>
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 600, color: error ? 'error.main' : 'text.primary' }}>
          {title}
        </Typography>
        {line && (
          <Typography
            component="span"
            variant="caption"
            data-testid={`${testId}-subtitle`}
            sx={{ display: 'block', wordBreak: 'break-word', color: error ? 'error.main' : 'text.secondary' }}
          >
            {line}
          </Typography>
        )}
      </Box>
      <ChevronRightRoundedIcon aria-hidden sx={{ color: 'text.secondary' }} />
    </ButtonBase>
  );
}
