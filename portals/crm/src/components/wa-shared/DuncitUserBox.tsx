import { Alert, Avatar, Card, CardContent, Stack, Typography } from '@mui/material';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import { useTranslation } from '@duncit/shell';
import { waInitials } from '@duncit/utils';

interface Props {
  user: {
    user_id: string;
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    profile_photo?: string | null;
  } | null;
}

/**
 * The Duncit account that has this WhatsApp number, or a line saying there is none. It is the small
 * version of MatchedUserBox: WhatsApp rows do not read devices or last activity.
 */
export default function DuncitUserBox({ user }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!user) {
    return (
      <Alert severity="info" variant="outlined" data-testid="duncit-user-none">
        {t('crmWaGen.duncit.none')}
      </Alert>
    );
  }
  const name = user.full_name || t('crmWaGen.duncit.unnamed');
  return (
    <Card variant="outlined" sx={{ borderColor: 'success.main' }} data-testid="duncit-user-box">
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Avatar alt="" src={user.profile_photo || undefined} sx={{ bgcolor: 'success.main' }}>
            {waInitials(name)}
          </Avatar>
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <VerifiedUserIcon color="success" fontSize="small" />
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                {t('crmWaGen.duncit.uses', { vars: { name } })}
              </Typography>
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
              {[user.email, user.phone].filter(Boolean).join(' · ') || t('crmWaGen.duncit.noContact')}
            </Typography>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
