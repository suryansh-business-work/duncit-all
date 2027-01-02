import { Avatar, Card, Divider, Stack, Typography } from '@mui/material';
import { formatRelative } from '../../components/app-header/queries';
import GroupLabel from '../../components/GroupLabel';
import { useTranslation } from '../../i18n/useTranslation';
import type { MyReferral } from './queries';

/** Who I have brought in, under their own small label. */
export default function ReferredFriends({ friends }: Readonly<{ friends: MyReferral['referred'] }>) {
  const { t } = useTranslation();

  return (
    <Stack spacing={1}>
      <GroupLabel testId="referral-page-friends-count" title={t('mweb.referral.friendsCount', { vars: { count: friends.length } })} />
      {friends.length === 0 ? (
        <Card sx={{ p: 2.5 }}>
          <Typography
            data-testid="referral-page-friends-empty"
            variant="body2"
            sx={{ color: 'text.secondary', textAlign: 'center' }}
          >
            {t('mweb.referral.empty')}
          </Typography>
        </Card>
      ) : (
        <Card data-testid="referral-page-friends-list">
          <Stack divider={<Divider />}>
            {friends.map((entry) => {
              const name = entry.full_name || t('mweb.referral.newMember');
              return (
                <Stack
                  key={entry.user_id}
                  data-testid={`referral-page-friend-${entry.user_id}`}
                  direction="row"
                  spacing={1.5}
                  sx={{ alignItems: 'center', px: 2, py: 1.5 }}
                >
                  <Avatar sx={{ width: 40, height: 40, fontSize: 16, fontWeight: 600, bgcolor: 'action.hover', color: 'secondary.main' }}>
                    {name.charAt(0).toUpperCase()}
                  </Avatar>
                  <Stack sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {formatRelative(entry.referred_at)} ago
                    </Typography>
                  </Stack>
                </Stack>
              );
            })}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}
