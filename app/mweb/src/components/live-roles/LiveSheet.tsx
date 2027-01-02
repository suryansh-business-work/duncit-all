import { useId, type ReactNode } from 'react';
import { Box, Drawer, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitRoundButton } from '@duncit/buttons';
import { spacing, typography } from '@duncit/auth-tokens';
import { APP_SHELL_MAX_WIDTH } from '../../app/appLayout';
import { useTranslation } from '../../i18n/useTranslation';
import { RADIUS } from '../../theme';
import { SOFT } from './liveStyles';

interface Props {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

/** The bottom sheet the guest's ticket opens on. Native twin: DuncitDialog's sheet. */
export default function LiveSheet({ title, subtitle, onClose, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Drawer
      data-testid="live-sheet"
      anchor="bottom"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': titleId,
          sx: {
            borderTopLeftRadius: `${RADIUS.dialog}px`,
            borderTopRightRadius: `${RADIUS.dialog}px`,
            maxHeight: '88dvh',
            maxWidth: APP_SHELL_MAX_WIDTH,
            mx: 'auto',
            bgcolor: 'background.paper',
            pb: 'env(safe-area-inset-bottom)',
          },
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: `${spacing.md}px`, px: 2.5, pt: 2.5, pb: 1, flexShrink: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: `${spacing.xs}px`, pt: '6px' }}>
          <Typography
            component="h2"
            id={titleId}
            sx={{ m: 0, fontSize: '1.125rem', fontWeight: typography.weight.semibold, lineHeight: '23px', overflowWrap: 'anywhere' }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography sx={{ fontSize: '0.875rem', color: 'text.secondary', lineHeight: '19px' }}>{subtitle}</Typography>
          )}
        </Box>
        <DuncitRoundButton
          data-testid="live-sheet-close"
          tone="surface"
          onClick={onClose}
          aria-label={t('mweb.common.close')}
          sx={{ bgcolor: SOFT, color: 'text.primary' }}
        >
          <CloseIcon />
        </DuncitRoundButton>
      </Box>
      <Box sx={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', px: 2.5, pt: 0.5, pb: 2.5 }}>{children}</Box>
    </Drawer>
  );
}
