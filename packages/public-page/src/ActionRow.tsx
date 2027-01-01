import type { ReactNode } from 'react';
import { Box, ButtonBase, CircularProgress, Typography } from '@mui/material';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';

interface Props {
  icon: ReactNode;
  label: string;
  /** A second, quieter line — the numbers behind the row. */
  detail?: string;
  /** The row's file is being made: it waits, with a spinner in the icon's place. */
  loading?: boolean;
  onClick: () => void;
  testId: string;
}

/** One full-width action of the published page, on a phone. */
export function ActionRow({
  icon,
  label,
  detail,
  loading = false,
  onClick,
  testId,
}: Readonly<Props>) {
  return (
    <ButtonBase
      onClick={onClick}
      disabled={loading}
      data-testid={testId}
      sx={{
        width: '100%',
        justifyContent: 'flex-start',
        textAlign: 'left',
        gap: 1.5,
        py: 1.5,
        minHeight: 52,
      }}
    >
      <Box sx={{ display: 'flex', color: 'primary.main' }}>
        {loading ? <CircularProgress size={20} aria-hidden /> : icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {label}
        </Typography>
        {detail && (
          <Typography variant="caption" component="p" color="text.secondary">
            {detail}
          </Typography>
        )}
      </Box>
      <ChevronRightRounded color="action" aria-hidden />
    </ButtonBase>
  );
}
