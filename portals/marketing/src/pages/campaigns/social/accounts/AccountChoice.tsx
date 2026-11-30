import type { Ref } from 'react';
import { Avatar, Checkbox, FormControlLabel, Link, Stack, Typography } from '@mui/material';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH } from '../../../../lib/routes';
import { STATUS_COLORS, STATUS_LABEL } from '../../../social-accounts-page/copy';
import PlatformIcon from '../../../social-accounts-page/PlatformIcon';
import type { SocialAccount } from '../../../social-accounts-page/queries';
import { useCampaignNumbers } from '../../rates';
import { isUsable } from './useNetworkAccounts';

interface Props {
  account: SocialAccount;
  checked: boolean;
  onToggle: () => void;
  onBlur: () => void;
  inputRef?: Ref<HTMLInputElement>;
}

/** What has to be done about an account that is not well, and where. */
function Trouble({ account }: Readonly<{ account: SocialAccount }>) {
  const { t } = useTranslation();
  const text = isUsable(account) ? t('marketing.campaigns.social.accounts.syncFailed') : t('marketing.campaigns.social.accounts.expired');
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary', pl: 4 }}>
      {text}{' '}
      <Link href={SOCIAL_ACCOUNTS_PATH} target="_blank" rel="noreferrer">
        {t('marketing.campaigns.social.accounts.open')}
      </Link>
    </Typography>
  );
}

/** One connected account, to post to or not. One that has to be reconnected cannot be picked, only taken out. */
export default function AccountChoice({ account, checked, onToggle, onBlur, inputRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { name, handle, avatar_url, platform, followers, status } = account;
  const followed = t('marketing.campaigns.social.accounts.followers', { count: followers, vars: { n: numbers.count(followers) } });

  return (
    <Stack data-testid={`campaign-account-${account.id}`}>
      <FormControlLabel
        disabled={!checked && !isUsable(account)}
        control={<Checkbox checked={checked} onChange={onToggle} onBlur={onBlur} slotProps={{ input: { ref: inputRef } }} />}
        label={
          <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Avatar src={avatar_url ?? undefined} alt="">
              <PlatformIcon platform={platform} />
            </Avatar>
            <Stack>
              <Typography variant="body2" sx={{ fontWeight: 'fontWeightBold' }}>
                {name}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {[handle, followed].filter(Boolean).join(' · ')}
              </Typography>
            </Stack>
            <StatusChip status={status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[status])} />
          </Stack>
        }
      />
      {status !== 'CONNECTED' && <Trouble account={account} />}
    </Stack>
  );
}
