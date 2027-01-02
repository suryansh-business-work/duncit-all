import { Box, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { radii, spacing, typography } from '@duncit/auth-tokens';
import { telUrl } from '../../pages/pod-pending-page/podPending';
import { useTranslation } from '../../i18n/useTranslation';
import type { LiveContact } from './liveRoleGroups';
import { INK_OUTLINE_SX, LIVE_CARD_SX, liveButtonSx, liveText, SOFT } from './liveStyles';

const AVATAR = 38;

interface Props {
  testId: string;
  /** What they are on this pod: Host, Venue, Club admin. */
  caption: string;
  contact: LiveContact | null | undefined;
  /** On a page of cards the row is its own card. */
  boxed?: boolean;
}

/** One person to reach about a live pod. No Call button without a number on file. */
export default function LiveContactRow({ testId, caption, contact, boxed = false }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!contact) return null;
  const call = t('mweb.liveRoles.call');
  return (
    <Box
      data-testid={testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: `${spacing.md}px`,
        ...(boxed ? { ...LIVE_CARD_SX, p: `${spacing.lg}px` } : {}),
      }}
    >
      <Box
        aria-hidden
        sx={{ width: AVATAR, height: AVATAR, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: SOFT }}
      >
        <Typography component="span" sx={liveText(typography.size.body, typography.weight.extrabold, 'primary.main')}>
          {contact.name.charAt(0).toUpperCase()}
        </Typography>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={liveText(typography.size.min, typography.weight.regular, 'text.secondary')}>{caption}</Typography>
        <Typography sx={{ ...liveText(typography.size.body, typography.weight.extrabold), overflowWrap: 'anywhere' }}>
          {contact.name}
        </Typography>
      </Box>
      {contact.phone && (
        <DuncitButton
          data-testid={`${testId}-call`}
          href={telUrl(contact.phone)}
          aria-label={`${call} ${contact.name}`}
          variant="outlined"
          color="inherit"
          sx={{ ...liveButtonSx('sm', radii.md), ...INK_OUTLINE_SX, flexShrink: 0 }}
        >
          {call}
        </DuncitButton>
      )}
    </Box>
  );
}
