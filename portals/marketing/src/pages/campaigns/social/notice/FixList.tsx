import { useId } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, AlertTitle, Box, Stack, Typography } from '@mui/material';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { integrationsPath, SOCIAL_ACCOUNTS_PATH } from '../../../../lib/routes';
import SetupGuide from '../../../social-accounts-page/setup-guide/SetupGuide';
import { mayEditCampaignSettings, mayPublishPosts } from '../../channels';
import { channelLabel } from '../../labels';
import type { SocialCampaignFix, SocialCampaignNetwork } from '../queries';
import { allPlaces, placesOf } from './fixes';

interface Props {
  network: Pick<SocialCampaignNetwork, 'channel' | 'category'>;
  fixes: readonly SocialCampaignFix[];
}

/** One thing to put right: what is missing, of which accounts, and which key of the Tech portal it is. */
function Fix({ fix: { gap, why, accounts }, category }: Readonly<{ fix: SocialCampaignFix; category: string }>) {
  const { t } = useTranslation();
  return (
    <Box component="li">
      <Typography variant="body2">{why}</Typography>
      {accounts.length > 0 && (
        <Typography variant="caption" component="p">
          {t('marketing.campaigns.social.fix.accounts', { vars: { names: accounts.join(', ') } })}
        </Typography>
      )}
      {placesOf(gap).includes('KEYS') && (
        <Typography variant="caption" component="p">
          {t('marketing.campaigns.social.fix.tech', { vars: { category } })}
        </Typography>
      )}
    </Box>
  );
}

/** What has to be put right on a network before posts go out and every figure can be read, and the way to where that is done. */
export default function FixList({ network: { channel, category }, fixes }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const titleId = useId();
  const places = allPlaces(fixes);
  if (fixes.length === 0) return null;

  return (
    <Alert severity="warning" role="region" aria-labelledby={titleId} data-testid="social-fixes">
      <AlertTitle id={titleId}>{t('marketing.campaigns.social.fix.title', { vars: { network: channelLabel(t, channel) } })}</AlertTitle>
      <Stack spacing={1.5}>
        <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2 }}>
          {fixes.map((fix) => (
            <Fix key={fix.gap} fix={fix} category={category} />
          ))}
        </Stack>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {places.has('ACCOUNTS') && (
            <DuncitButton size="small" variant="outlined" component={RouterLink} to={SOCIAL_ACCOUNTS_PATH} startIcon={<ManageAccountsOutlinedIcon />}>
              {t('marketing.campaigns.social.fix.openAccounts')}
            </DuncitButton>
          )}
          {places.has('KEYS') && mayEditCampaignSettings(user?.roles) && (
            <DuncitButton size="small" variant="outlined" component={RouterLink} to={integrationsPath(category)} startIcon={<VpnKeyOutlinedIcon />}>
              {t('marketing.social.openSettings')}
            </DuncitButton>
          )}
          {places.has('GUIDE') && mayPublishPosts(user?.roles) && <SetupGuide platform={channel} />}
        </Stack>
      </Stack>
    </Alert>
  );
}
