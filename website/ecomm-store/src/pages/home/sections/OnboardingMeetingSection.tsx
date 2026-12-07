import { Box, Stack, Typography } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import ShoppingBagRoundedIcon from '@mui/icons-material/ShoppingBagRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import WorkRoundedIcon from '@mui/icons-material/WorkRounded';
import { onboardingMeetingCopy, onboardingMeetingRoles, type OnboardingRoleSlug } from '@duncit/brand/onboarding-meeting';

import { EARNWITH_URL } from '../../../config/env';
import { visuallyHidden } from '../../../lib/a11y';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T, tintAt } from '../../../theme/tokens';

const ROLE_ICONS: Record<OnboardingRoleSlug, typeof StorefrontRoundedIcon> = {
  venue: StorefrontRoundedIcon,
  host: MicRoundedIcon,
  'club-admin': GroupsRoundedIcon,
  ecomm: ShoppingBagRoundedIcon,
  freelancer: WorkRoundedIcon,
};

const HEADING_ID = 'onboarding-meeting-heading';

const CARD_SX = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  minHeight: 220,
  p: 2.5,
  border: 2,
  borderColor: T.ink,
  borderRadius: `${T.radius.card}px`,
  boxShadow: `6px 6px 0 ${T.ink}`,
  color: T.ink,
  textDecoration: 'none',
  transition: 'transform 220ms ease, box-shadow 220ms ease',
  '&:hover, &:focus-visible': { transform: 'translate(-3px, -3px)', boxShadow: `9px 9px 0 ${T.ink}` },
  '&:focus-visible': { outline: `3px solid ${T.cta}`, outlineOffset: 4 },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover, &:focus-visible': { transform: 'none' } },
} as const;

/**
 * "Set an onboarding meeting with us": the same five role cards every Duncit
 * website shows, each opening its Earn with Duncit role page at the booking
 * section in a new tab. Links and copy come from @duncit/brand, so the store
 * and the Astro sites can never point at different pages.
 */
export function OnboardingMeetingSection() {
  const { t } = useStoreT();
  const copy = onboardingMeetingCopy(t);
  const roles = onboardingMeetingRoles(t, EARNWITH_URL);
  return (
    <Box
      component="section"
      aria-labelledby={HEADING_ID}
      data-testid="onboarding-meeting"
      sx={{ bgcolor: T.surface, borderRadius: `${T.radius.card}px`, boxShadow: T.shadow, px: { xs: 2.5, md: 5 }, py: { xs: 3.5, md: 5 } }}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ alignItems: { md: 'flex-end' }, justifyContent: 'space-between' }}>
        <Stack spacing={1.25} sx={{ minWidth: 0, maxWidth: 640 }}>
          <Typography variant="overline" component="p" sx={{ color: T.ctaInk, fontWeight: 800, lineHeight: 1.4 }}>
            {copy.eyebrow}
          </Typography>
          <Typography id={HEADING_ID} variant="h2" component="h2" sx={{ fontWeight: 800 }}>
            {copy.heading}
          </Typography>
          <Typography color="text.secondary">{copy.text}</Typography>
        </Stack>
        <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0, flexShrink: 0 }}>
          {copy.points.map((point) => (
            <Stack component="li" key={point} direction="row" spacing={1} sx={{ alignItems: 'center', fontWeight: 700 }}>
              <CheckCircleRoundedIcon fontSize="small" sx={{ color: T.ctaInk }} aria-hidden />
              <span>{point}</span>
            </Stack>
          ))}
        </Stack>
      </Stack>
      <Box
        component="ul"
        aria-label={copy.listLabel}
        sx={{
          listStyle: 'none',
          m: 0,
          mt: { xs: 3, md: 4 },
          p: 0,
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' },
        }}
      >
        {roles.map((role, position) => {
          const Icon = ROLE_ICONS[role.slug];
          return (
            <li key={role.slug}>
              <Box component="a" href={role.href} target="_blank" rel="noopener noreferrer" data-testid={`onboarding-role-${role.slug}`} sx={{ ...CARD_SX, bgcolor: tintAt(position) }}>
                <Box sx={{ display: 'grid', placeItems: 'center', width: 52, height: 52, borderRadius: `${T.radius.control}px`, bgcolor: T.navBar, color: T.onBrand, transform: 'rotate(-6deg)' }}>
                  <Icon aria-hidden />
                </Box>
                <Typography component="span" sx={{ mt: 2, fontWeight: 800, fontSize: '1.25rem' }}>
                  {role.title}
                </Typography>
                <Typography component="span" variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {role.text}
                </Typography>
                <Stack direction="row" spacing={1.5} sx={{ mt: 'auto', pt: 2, alignItems: 'center', justifyContent: 'space-between', fontWeight: 800 }}>
                  <span>
                    {copy.cta}
                    <Box component="span" sx={visuallyHidden}>
                      {' '}
                      {t('ecommStore.common.newTab')}
                    </Box>
                  </span>
                  <Box component="span" sx={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: `${T.radius.pill}px`, bgcolor: T.navBar, color: T.onBrand }}>
                    <ArrowForwardRoundedIcon fontSize="small" aria-hidden />
                  </Box>
                </Stack>
              </Box>
            </li>
          );
        })}
      </Box>
    </Box>
  );
}
