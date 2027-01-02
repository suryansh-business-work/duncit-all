import { Box, Stack, Typography } from '@mui/material';
import CallIcon from '@mui/icons-material/Call';
import { DuncitButton } from '@duncit/buttons';
import { spacing, typography } from '@duncit/auth-tokens';
import { telUrl } from '../../pages/pod-pending-page/podPending';
import { useTranslation } from '../../i18n/useTranslation';
import type { LiveContact } from './liveRoleGroups';

interface Props {
  testId: string;
  /** What they are on this pod: Host, Venue, Club admin. */
  caption: string;
  contact: LiveContact | null | undefined;
}

/** One person to reach about a live pod. No Call button without a number on file. */
export default function LiveContactRow({ testId, caption, contact }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!contact) return null;
  const call = t('mweb.liveRoles.call');
  return (
    <Stack direction="row" data-testid={testId} sx={{ alignItems: 'center', gap: `${spacing.md}px` }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: typography.size.min, fontWeight: 600, color: 'text.secondary' }}>{caption}</Typography>
        <Typography sx={{ fontSize: typography.size.body, fontWeight: 600, overflowWrap: 'anywhere' }}>{contact.name}</Typography>
      </Box>
      {contact.phone && (
        <DuncitButton
          data-testid={`${testId}-call`}
          href={telUrl(contact.phone)}
          aria-label={`${call} ${contact.name}`}
          variant="outlined"
          startIcon={<CallIcon fontSize="small" />}
          sx={{ minHeight: 44, flexShrink: 0 }}
        >
          {call}
        </DuncitButton>
      )}
    </Stack>
  );
}
