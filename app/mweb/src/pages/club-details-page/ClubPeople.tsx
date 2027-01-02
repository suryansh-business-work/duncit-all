import { useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Avatar, AvatarGroup, ButtonBase, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import PodAttendeesDialog, { type AttendeePerson } from '../../components/pod-details/PodAttendeesDialog';
import { useTranslation } from '../../i18n/useTranslation';
import { avatarFanSx } from '../../components/motion/avatarFan';
import ClubFriendsDialog from './ClubFriendsDialog';

const CLUB_MEMBERS = gql`
  query ClubMembers($ids: [ID!]!) {
    publicUsersByIds(user_ids: $ids) {
      user_id
      full_name
      profile_photo
    }
  }
`;

interface ClubMember {
  user_id: string;
  full_name?: string | null;
  profile_photo?: string | null;
}

interface Props {
  memberIds: string[];
  /** The members the viewer follows — a subset of `memberIds`. */
  friendIds: string[];
}

/** AvatarGroup's `max`, and how far apart two of its 36px faces sit. */
const SHOWN_FACES = 5;
const FACE_STEP = 28;

const AVATARS_SX = {
  '& .MuiAvatar-root': {
    width: 36,
    height: 36,
    fontSize: 13,
    bgcolor: 'action.selected',
    color: 'text.primary',
    border: '2px solid',
    borderColor: 'background.paper',
  },
} as const;

/** Who has actually turned up — every distinct attendee of the club's pods —
 * and which of them are the viewer's friends. */
export default function ClubPeople({ memberIds, friendIds }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'members' | 'friends' | null>(null);
  const { data } = useQuery<{ publicUsersByIds: ClubMember[] }>(CLUB_MEMBERS, {
    variables: { ids: memberIds },
    fetchPolicy: 'cache-and-network',
  });

  const people = useMemo<AttendeePerson[]>(() => {
    const byId = new Map((data?.publicUsersByIds ?? []).map((person) => [person.user_id, person]));
    return memberIds.map((id) => {
      const person = byId.get(id);
      return {
        user_id: id,
        full_name: person?.full_name ?? null,
        profile_photo: person?.profile_photo ?? null,
        is_host: false,
      };
    });
  }, [data, memberIds]);
  const friends = people.filter((person) => friendIds.includes(person.user_id));

  return (
    <Stack data-testid="club-members" spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography sx={{ fontWeight: 700 }}>{t('mweb.clubDetails.members', { count: memberIds.length })}</Typography>
        {friends.length > 0 && (
          <DuncitButton data-testid="club-friends-view-all" variant="text" size="small" onClick={() => setOpen('friends')} sx={{ px: 0.5, color: 'accent.main' }}>
            {t('mweb.clubDetails.friends', { count: friends.length })}
          </DuncitButton>
        )}
      </Stack>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <ButtonBase
          data-testid="club-members-view-all"
          onClick={() => setOpen('members')}
          aria-label={t('mweb.clubDetails.viewAllClubMembers')}
          sx={{ borderRadius: 999 }}
        >
          <AvatarGroup max={SHOWN_FACES} sx={[avatarFanSx(Math.min(people.length, SHOWN_FACES), FACE_STEP), AVATARS_SX]}>
            {people.map((person) => (
              <Avatar key={person.user_id} src={person.profile_photo || undefined} alt={person.full_name || ''}>
                {(person.full_name?.[0] ?? '?').toUpperCase()}
              </Avatar>
            ))}
          </AvatarGroup>
        </ButtonBase>
        <DuncitButton data-testid="club-members-header-action" variant="text" size="small" onClick={() => setOpen('members')} sx={{ color: 'accent.main' }}>
          {t('mweb.home.seeAll')}
        </DuncitButton>
      </Stack>
      <PodAttendeesDialog open={open === 'members'} people={people} onClose={() => setOpen(null)} />
      <ClubFriendsDialog open={open === 'friends'} friends={friends} onClose={() => setOpen(null)} />
    </Stack>
  );
}
