import { Avatar, Stack, Tooltip, Typography } from '@mui/material';
import VerifiedIcon from '@mui/icons-material/Verified';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { REACH_COLORS, REACH_LABEL, REASON_LABEL, handleUnder, nameOf } from '../copy';
import type { SocialFollower } from '../queries';

type Person = Pick<SocialFollower, 'name' | 'username'> & Partial<Pick<SocialFollower, 'avatar_url' | 'verified'>>;

/** Who it is: picture, name, @username, and the network's check mark. */
export function PersonCell({ person }: Readonly<{ person: Person }>) {
  const { t } = useTranslation();
  const handle = handleUnder(person);
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', height: '100%', minWidth: 0 }}>
      <Avatar src={person.avatar_url || undefined} alt="" sx={(theme) => ({ width: theme.spacing(3.5), height: theme.spacing(3.5) })} />
      <Stack sx={{ minWidth: 0, lineHeight: 1.2 }}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Typography variant="body2" noWrap>
            {nameOf(person, t)}
          </Typography>
          {person.verified && (
            <Tooltip title={t('marketing.followers.verified')}>
              <VerifiedIcon color="info" fontSize="inherit" />
            </Tooltip>
          )}
        </Stack>
        {handle && (
          <Typography variant="caption" color="text.secondary" noWrap>
            {handle}
          </Typography>
        )}
      </Stack>
    </Stack>
  );
}

/** Whether they can be messaged, with why not under it. */
export function ReachCell({ follower }: Readonly<{ follower: Pick<SocialFollower, 'reach' | 'reason'> }>) {
  const { t } = useTranslation();
  return (
    <Stack sx={{ justifyContent: 'center', alignItems: 'flex-start', height: '100%', minWidth: 0 }}>
      <StatusChip status={follower.reach} colorMap={REACH_COLORS} label={t(REACH_LABEL[follower.reach])} />
      {follower.reason !== 'READY' && (
        <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: '100%' }}>
          {t(REASON_LABEL[follower.reason])}
        </Typography>
      )}
    </Stack>
  );
}
