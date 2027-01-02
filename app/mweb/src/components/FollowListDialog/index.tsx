import { useEffect } from 'react';
import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { followActionFor, readFollowStatus } from '@duncit/utils';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import ResponsiveDialog from '../ResponsiveDialog';
import FollowRow, { type Person } from './FollowRow';
import {
  CANCEL_FOLLOW_REQUEST,
  FOLLOW_USER,
  UNFOLLOW_USER,
} from '../../pages/hosts-venues-page/queries';
import { useTranslation } from '../../i18n/useTranslation';
import type { Translate } from '../../i18n/fallback';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

export const FOLLOW_LISTS = gql`
  query FollowLists($userId: ID!) {
    followersOf(user_id: $userId) {
      user_id
      username
      full_name
      first_name
      profile_photo
      is_following
      follow_status
      follows_viewer
    }
    followingOf(user_id: $userId) {
      user_id
      username
      full_name
      first_name
      profile_photo
      is_following
      follow_status
      follows_viewer
    }
  }
`;

type Tab = 'followers' | 'following';
const followTabs = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'followers', label: t('mweb.followList.followers') },
  { value: 'following', label: t('mweb.nav.following') },
];

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  initialTab: Tab;
  viewerId?: string;
}

/** Followers / Following list dialog (bug 9) — opened from the profile counts.
 * Lists each person's avatar, name, @handle + a follow toggle; rows open /u/:id. */
export default function FollowListDialog({ open, onClose, userId, initialTab, viewerId }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Own key: this dialog opens over pages that have their own tab strip.
  const tabs = useTabParam<Tab>({
    items: followTabs(t),
    fallback: initialTab,
    param: 'selectedtab_connections',
  });
  const tab = tabs.value;
  const selectTab = tabs.onChange;
  // Which count was clicked decides the tab, so opening pins it in the URL —
  // otherwise a key left over from the last open would outrank the prop.
  useEffect(() => {
    if (open) selectTab(initialTab);
  }, [open, initialTab, selectTab]);

  const { data, loading, refetch } = useQuery<any>(FOLLOW_LISTS, {
    variables: { userId },
    skip: !open || !userId,
    fetchPolicy: 'cache-and-network',
  });
  const [followUser] = useMutation<any>(FOLLOW_USER);
  const [unfollowUser] = useMutation<any>(UNFOLLOW_USER);
  const [cancelRequest] = useMutation<any>(CANCEL_FOLLOW_REQUEST);

  const toggle = async (person: Person) => {
    const mutations = {
      FOLLOW: followUser,
      UNFOLLOW: unfollowUser,
      CANCEL_REQUEST: cancelRequest,
    };
    await mutations[followActionFor(readFollowStatus(person))]({
      variables: { user_id: person.user_id },
    });
    await refetch();
  };

  const people: Person[] = (tab === 'followers' ? data?.followersOf : data?.followingOf) ?? [];
  const openProfile = (id: string) => {
    onClose();
    navigate(`/u/${id}`);
  };

  const emptyOrList = people.length === 0 ? (
    <Typography
      data-testid="follow-list-dialog-empty"
      role="status"
      sx={{
        color: "text.secondary",
        textAlign: "center",
        py: 4,
        fontSize: 14,
        fontWeight: 500
      }}>
      {tab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
    </Typography>
  ) : (
    <Box data-testid="follow-list-dialog-list" sx={{ '& > * + *': { borderTop: 1, borderColor: 'divider' }, ...RISE_CHILDREN_SX }}>
      {people.map((person) => (
        <FollowRow
          key={person.user_id}
          person={person}
          isSelf={person.user_id === viewerId}
          onToggle={toggle}
          onOpen={openProfile}
        />
      ))}
    </Box>
  );

  return (
    <ResponsiveDialog open={open} onClose={onClose} title={t('mweb.followList.connections')} sheetMaxHeight="80dvh" testId="follow-list-dialog">
      <DuncitTabs {...tabs} variant="fullWidth" sx={{ mb: 1 }} />
      {loading && people.length === 0 ? (
        <Stack
          data-testid="follow-list-dialog-loading"
          sx={{
            alignItems: "center",
            py: 4
          }}>
          <CircularProgress size={28} aria-label={t('mweb.a11y.loading')} />
        </Stack>
      ) : (
        emptyOrList
      )}
    </ResponsiveDialog>
  );
}
