import { Box, Link, Typography } from '@mui/material';
import { onboardingMeetingCopy, onboardingMeetingRoles } from '@duncit/brand/onboarding-meeting';

import { earnwithUrl } from '../../../config/env';
import { visuallyHidden } from '../../../lib/a11y';
import { useStoreT } from '../../../i18n';
import { SPLIT_SX } from '../../../theme/layout';
import { STORE_TOKENS as T } from '../../../theme/tokens';

const HEADING_ID = 'onboarding-meeting-heading';

const ROW_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: '150px minmax(0, 1fr) auto' },
  alignItems: 'center',
  columnGap: { xs: '16px', md: '24px' },
  borderTop: 1,
  borderColor: T.border,
  minHeight: 76,
  py: { xs: '14px', md: 0 },
} as const;

/**
 * "Work with Duncit": the same five roles every Duncit website offers an
 * onboarding call for, one row each, opening its Earn with Duncit role page at
 * the booking section in a new tab. The roles, their words and links come from
 * @duncit/brand, so the store and the Astro sites can never point apart.
 */
export function OnboardingMeetingSection() {
  const { t } = useStoreT();
  const copy = onboardingMeetingCopy(t);
  const roles = onboardingMeetingRoles(t, earnwithUrl());
  return (
    <Box component="section" aria-labelledby={HEADING_ID} data-testid="onboarding-meeting" sx={SPLIT_SX}>
      <Box>
        <Typography id={HEADING_ID} variant="h2">
          {t('ecommStore.work.title')}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: '16px', fontSize: '1.125rem', maxWidth: '24em' }}>
          {t('ecommStore.work.text')}
        </Typography>
      </Box>
      <Box component="ul" aria-label={copy.listLabel} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {roles.map((role) => (
          <Box component="li" key={role.slug} sx={ROW_SX}>
            <Typography variant="h3" sx={{ fontSize: { xs: '1.375rem', md: '1.375rem' } }}>
              {role.title}
            </Typography>
            <Typography color="text.secondary" sx={{ gridRow: { xs: 2, md: 'auto' }, gridColumn: { xs: '1 / 3', md: 'auto' } }}>
              {role.text}
            </Typography>
            <Link
              href={role.href}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`onboarding-role-${role.slug}`}
              sx={{ fontWeight: 600, py: '12px', whiteSpace: 'nowrap', gridRow: { xs: 1, md: 'auto' }, gridColumn: { xs: 2, md: 'auto' } }}
            >
              {copy.cta}
              <Box component="span" sx={visuallyHidden}>
                {' '}
                {role.title} {t('ecommStore.common.newTab')}
              </Box>
            </Link>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
