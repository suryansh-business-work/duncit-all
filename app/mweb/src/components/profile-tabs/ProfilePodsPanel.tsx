import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import { nothingUpcoming } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { RequestEventCard } from '../event-request';
import ProfilePodLists from './ProfilePodLists';
import { USER_HOSTED_PODS, USER_JOINED_PODS } from './queries';

export type ProfilePodsKind = 'joined' | 'hosted';

interface Props {
  userId: string;
  kind: ProfilePodsKind;
  /** The host's name, on SOMEONE ELSE's hosted tab: with nothing coming up,
   * the viewer may request an event. Absent on the owner's own profile. */
  requestFromHost?: string;
}

/**
 * A profile tab's pods — the ones this member joined, or the ones they host —
 * split into Upcoming and Past, each opening its pod. A host with nothing
 * coming up offers the viewer "Request an event" under them.
 * Twin of native `ProfilePodsPanel` (rule 27).
 */
export default function ProfilePodsPanel({ userId, kind, requestFromHost }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<any>(kind === 'joined' ? USER_JOINED_PODS : USER_HOSTED_PODS, {
    variables: { user_id: userId },
    fetchPolicy: 'cache-and-network',
  });
  const pods: any[] = (kind === 'joined' ? data?.userJoinedPods : data?.pods) ?? [];
  const request =
    kind === 'hosted' && requestFromHost !== undefined && nothingUpcoming(pods) ? (
      <RequestEventCard targetType="HOST" targetId={userId} targetName={requestFromHost} />
    ) : null;

  if (loading && !data) {
    return (
      <Stack sx={{ alignItems: 'center', py: 6 }} data-testid={`profile-pods-${kind}-loading`}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  }
  if (error) return <Alert severity="error">{t('mweb.profile.podsLoadFailed')}</Alert>;
  if (pods.length === 0) {
    return (
      <Stack spacing={1}>
        <Typography
          variant="body2"
          data-testid={`profile-pods-${kind}-empty`}
          sx={{ color: 'text.secondary', textAlign: 'center', py: 5, fontWeight: 500 }}
        >
          {kind === 'joined' ? t('mweb.profile.noJoinedPods') : t('mweb.profile.noHostedPods')}
        </Typography>
        {request}
      </Stack>
    );
  }
  return (
    <Stack spacing={2} data-testid={`profile-pods-${kind}`} sx={{ pt: 2.5, minWidth: 0 }}>
      <ProfilePodLists pods={pods} kind={kind} />
      {request}
    </Stack>
  );
}
