import { Box, Stack, Typography } from '@mui/material';
import ShareIcon from '@mui/icons-material/ShareOutlined';
import { DuncitButton, DuncitRoundButton } from '@duncit/buttons';
import ProfileAvatar from '../../components/profile-avatar';
import { useTranslation } from '../../i18n/useTranslation';
import { shareProfile } from '../../utils/share';

export interface AccountProfileHeaderProps {
  me: any;
  onEdit: () => void;
  /** Refresh the page after the photo/story changes. */
  onChanged?: () => void;
}

/** Who you are: photo (with the story control), name and handle, then Share and
 * Edit. Bio and roles are on the profile itself. Native twin. */
export default function AccountProfileHeader({
  me,
  onEdit,
  onChanged,
}: Readonly<AccountProfileHeaderProps>) {
  const { t } = useTranslation();
  const name = me.full_name || `${me.first_name ?? ''} ${me.last_name ?? ''}`.trim();

  return (
    <Stack data-testid="account-profile-header" direction="row" spacing={1} sx={{ alignItems: 'center', px: 1 }}>
      <ProfileAvatar photo={me.profile_photo} name={name} size={56} onChanged={onChanged} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h2" sx={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
          {name}
        </Typography>
        {me.username ? (
          <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
            @{me.username}
          </Typography>
        ) : null}
      </Box>
      <DuncitRoundButton
        data-testid="account-share"
        tone="surface"
        aria-label={t('mweb.common.shareProfile')}
        onClick={() => shareProfile(me.user_id, name, me.username)}
        sx={{ bgcolor: 'background.paper' }}
      >
        <ShareIcon fontSize="small" />
      </DuncitRoundButton>
      <DuncitButton
        data-testid="account-edit"
        aria-label={t('mweb.account.editProfile')}
        onClick={onEdit}
        sx={{ minHeight: 40, px: 2.25, borderRadius: 999, bgcolor: 'background.paper', fontWeight: 700 }}
      >
        {t('mweb.account.editShort')}
      </DuncitButton>
    </Stack>
  );
}
