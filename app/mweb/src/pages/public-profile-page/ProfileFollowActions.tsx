import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Box } from '@mui/material';
import { followActionFor, readFollowStatus } from '@duncit/utils';
import FollowButton from '../../components/FollowButton';
import { CANCEL_FOLLOW_REQUEST, FOLLOW_USER, UNFOLLOW_USER } from '../hosts-venues-page/queries';

interface Props {
  profile: {
    user_id: string;
    follow_status?: string | null;
    is_following?: boolean | null;
    /** The other direction of the edge — this person follows the viewer. */
    follows_viewer?: boolean | null;
  };
  /** Re-read the profile once anything changed; the server is the authority. */
  onChanged: () => Promise<unknown>;
}

/**
 * The viewer's follow button on a profile. It is read from the profile itself,
 * never from a notification: `follow_status` drives Follow / Follow Back /
 * Requested / Following. An inbound ask has its own card, ProfileFollowRequest.
 * Twin of native's ProfileFollowActions (rule 27).
 */
export default function ProfileFollowActions({ profile, onChanged }: Readonly<Props>) {
  const [follow] = useMutation<any>(FOLLOW_USER);
  const [unfollow] = useMutation<any>(UNFOLLOW_USER);
  const [cancelRequest] = useMutation<any>(CANCEL_FOLLOW_REQUEST);
  const [busy, setBusy] = useState(false);

  const status = readFollowStatus(profile);
  const mutations = { FOLLOW: follow, UNFOLLOW: unfollow, CANCEL_REQUEST: cancelRequest };

  const toggleFollow = async () => {
    setBusy(true);
    try {
      await mutations[followActionFor(status)]({ variables: { user_id: profile.user_id } });
      await onChanged();
    } catch {
      // The server is re-read either way; a failed tap simply leaves the
      // button on the state the server still reports.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box data-testid="profile-follow-actions">
      <FollowButton
        fullWidth
        status={status}
        followsViewer={profile.follows_viewer}
        loading={busy}
        disabled={busy}
        onToggle={() => toggleFollow().catch(() => undefined)}
      />
    </Box>
  );
}
