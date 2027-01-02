import type { MouseEventHandler, ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Badge } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { DuncitIconButton } from '@duncit/buttons';
import { mergeSx } from '@duncit/ui';

import { STORE_TOKENS as T } from '../../theme/tokens';

interface HeaderActionProps {
  icon: ReactNode;
  'aria-label': string;
  /** Renders as an in-app link instead of a button. */
  to?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  /** A count bubble on the icon; 0 shows none. */
  badge?: number;
  'aria-haspopup'?: 'dialog' | 'menu';
  'aria-expanded'?: boolean;
  'aria-controls'?: string;
  sx?: SxProps<Theme>;
  testId?: string;
}

/** The count on the wishlist and cart icons: one of the few places red is used. */
export const COUNT_BADGE_SX = { '& .MuiBadge-badge': { bgcolor: T.brand, color: T.onBrand, fontSize: '0.75rem', minWidth: 18, height: 18, px: '4px' } } as const;

const ACTION_SX = { width: 44, height: 44, color: T.ink, '&:hover': { bgcolor: T.brandTint }, '& .MuiSvgIcon-root': { fontSize: '1.375rem' } } as const;

/** One of the header's icons: a 44px button or link. */
export function HeaderAction({ icon, to, badge = 0, sx, testId, ...aria }: Readonly<HeaderActionProps>) {
  const body = (
    <Badge badgeContent={badge > 0 ? badge : undefined} max={99} slotProps={{ badge: { 'aria-hidden': true } }} sx={COUNT_BADGE_SX}>
      {icon}
    </Badge>
  );
  if (to) {
    return (
      <DuncitIconButton component={RouterLink} to={to} aria-label={aria['aria-label']} sx={mergeSx(ACTION_SX, sx)} data-testid={testId}>
        {body}
      </DuncitIconButton>
    );
  }
  return (
    <DuncitIconButton {...aria} sx={mergeSx(ACTION_SX, sx)} data-testid={testId}>
      {body}
    </DuncitIconButton>
  );
}
