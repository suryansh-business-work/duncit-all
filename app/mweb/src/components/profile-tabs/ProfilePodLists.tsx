import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import { PROFILE_PAST_PREVIEW, profilePodTimeline } from '@duncit/utils';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import { openPod } from '../../lib/open-pod';
import ProfilePodCard from './ProfilePodCard';
import ProfilePodPills, { type PodsWhen } from './ProfilePodPills';
import ProfilePodRow from './ProfilePodRow';
import { profilePodText, type ProfilePod } from './profilePodText';
import type { ProfilePodsKind } from './ProfilePodsPanel';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

/** The pills over a tab's pods: Upcoming as big cards with the latest past ones
 * under them, Past as rows. Native twin: ProfilePodLists. */
export default function ProfilePodLists({
  pods,
  kind,
}: Readonly<{ pods: ProfilePod[]; kind: ProfilePodsKind }>) {
  const { t } = useTranslation();
  const { format } = usePricing();
  const navigate = useNavigate();
  const [when, setWhen] = useState<PodsWhen>('upcoming');
  const { upcoming, past } = profilePodTimeline(pods);
  const rows = when === 'past' ? past : past.slice(0, PROFILE_PAST_PREVIEW);
  const props = (pod: ProfilePod) => ({
    pod,
    text: profilePodText(pod, kind, format, t),
    onOpen: () => openPod(navigate, pod),
  });

  return (
    <Stack spacing={3}>
      <ProfilePodPills value={when} upcoming={upcoming.length} past={past.length} onChange={setWhen} />
      {(when === 'upcoming' ? upcoming : past).length === 0 && (
        <Typography variant="body2" data-testid={`profile-pods-none-${when}`} sx={{ color: 'text.secondary' }}>
          {when === 'upcoming' ? t('mweb.profile.noUpcomingPods') : t('mweb.profile.noPastPods')}
        </Typography>
      )}
      {when === 'upcoming' && upcoming.length > 0 && (
        <Box
          sx={{
            display: 'grid',
            // `min(…, 100%)` keeps a lone column inside a narrow container.
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(268px, 100%), 1fr))',
            gap: 3,
            ...RISE_CHILDREN_SX,
          }}
        >
          {upcoming.map((pod) => (
            <ProfilePodCard key={pod.id} {...props(pod)} />
          ))}
        </Box>
      )}
      {rows.length > 0 && (
        <Stack spacing={2} sx={RISE_CHILDREN_SX}>
          {when === 'upcoming' && (
            <Typography component="h2" sx={{ fontSize: 15, fontWeight: 700, pt: 1 }}>
              {t('mweb.profile.pastPods')}
            </Typography>
          )}
          {rows.map((pod) => (
            <ProfilePodRow key={pod.id} {...props(pod)} />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
