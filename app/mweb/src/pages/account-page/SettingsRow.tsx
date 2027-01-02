import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, ButtonBase, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRightRounded';

export interface SettingsRowProps {
  testId: string;
  icon: ReactNode;
  title: string;
  subtitle?: string;
  /** Makes the whole row a button, with a chevron. */
  onClick?: () => void;
  /** Makes the whole row a link, with a chevron. */
  to?: string;
  /** What sits at the row's end: a switch, a chip, a value. */
  right?: ReactNode;
  /** `right` already says how the row ends, so no chevron follows it. */
  noChevron?: boolean;
  tone?: 'accent' | 'danger';
}

const ROW_SX = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  gap: 2,
  width: '100%',
  minHeight: 64,
  px: 2,
  py: 1.25,
  textAlign: 'left',
} as const;

/** One row of Profile Settings: icon, words, and what it leads to. A row with
 * its own control (a switch) takes neither `onClick` nor `to`. Native twin. */
export default function SettingsRow({
  testId,
  icon,
  title,
  subtitle,
  onClick,
  to,
  right,
  tone = 'accent',
  noChevron = false,
}: Readonly<SettingsRowProps>) {
  const danger = tone === 'danger';
  const chevron = (onClick || to) && !danger && !noChevron;
  const body = (
    <>
      <Box aria-hidden sx={{ display: 'flex', color: danger ? 'error.main' : 'primary.main' }}>
        {icon}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 600, color: danger ? 'error.main' : 'text.primary' }}>
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {right}
      {chevron ? <ChevronRightIcon sx={{ color: 'text.secondary' }} /> : null}
    </>
  );

  if (to) {
    return (
      <ButtonBase data-testid={testId} component={RouterLink} to={to} sx={ROW_SX}>
        {body}
      </ButtonBase>
    );
  }
  if (onClick) {
    return (
      <ButtonBase data-testid={testId} onClick={onClick} sx={ROW_SX}>
        {body}
      </ButtonBase>
    );
  }
  return (
    <Box data-testid={testId} sx={ROW_SX}>
      {body}
    </Box>
  );
}
