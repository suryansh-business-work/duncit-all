import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, ButtonBase, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  icon: ReactNode;
  label: string;
  testId: string;
  /** What a screen reader says when the short word alone is not enough. */
  ariaLabel?: string;
  tour?: string;
  to?: string;
  disabled?: boolean;
  onClick?: () => void;
}

/** One square shortcut under a booking. Native twin: ActionTile. */
export default function ActionTile({ icon, label, testId, ariaLabel, tour, to, disabled, onClick }: Readonly<Props>) {
  const link = to ? { component: RouterLink, to } : {};
  return (
    <ButtonBase
      {...link}
      data-testid={testId}
      data-tour={tour}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      focusRipple
      sx={{
        flex: '1 1 0',
        minWidth: 0,
        flexDirection: 'column',
        justifyContent: 'flex-start',
        gap: `${spacing.sm}px`,
        borderRadius: '20px',
        fontFamily: 'inherit',
        '&.Mui-disabled': { opacity: 0.45 },
      }}
    >
      <Box
        aria-hidden
        sx={{
          width: 56,
          height: 56,
          borderRadius: '20px',
          bgcolor: 'background.paper',
          color: 'primary.main',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {icon}
      </Box>
      <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, textAlign: 'center' }}>
        {label}
      </Typography>
    </ButtonBase>
  );
}
