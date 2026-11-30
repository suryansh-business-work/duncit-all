import { Avatar, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH, dmPath } from '../../../lib/routes';
import PlatformIcon from '../../social-accounts-page/PlatformIcon';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import { UNSUPPORTED_REASON } from '../copy';
import type { SocialChatAccount, SocialChatChannel } from '../queries';
import CapabilityChips from './CapabilityChips';

type Translate = ReturnType<typeof useTranslation>['t'];

/** Why an account can or cannot message, in words. */
function readinessOf(account: SocialChatAccount, t: Translate): string {
  if (account.ready) return t('marketing.chats.accountReady');
  if (account.missing_permission) return t('marketing.chats.accountNeeds', { vars: { permission: account.missing_permission } });
  return t('marketing.chats.accountExpired');
}

function AccountLine({ account }: Readonly<{ account: SocialChatAccount }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }} data-testid={`dm-account-${account.id}`}>
      <Avatar src={account.avatar_url || undefined} alt="" />
      <Stack sx={{ minWidth: 0 }}>
        <Typography variant="body2" noWrap>
          {account.name || account.handle}
        </Typography>
        <Typography variant="caption" color={account.ready ? 'text.secondary' : 'error'} sx={{ overflowWrap: 'anywhere' }}>
          {readinessOf(account, t)}
        </Typography>
      </Stack>
    </Stack>
  );
}

function stateOf(channel: SocialChatChannel, t: Translate): { label: string; color: 'default' | 'success' | 'warning' } {
  if (!channel.supported) return { label: t('marketing.chats.stateUnsupported'), color: 'default' };
  if (channel.enabled) return { label: t('marketing.chats.stateReady'), color: 'success' };
  return { label: t('marketing.chats.stateNotReady'), color: 'warning' };
}

/** A network's messages at a glance: whether it has any here, who is connected, what waits and what a chat can carry. */
export default function ChannelCard({ channel }: Readonly<{ channel: SocialChatChannel }>) {
  const { t } = useTranslation();
  const name = t(PLATFORM_LABEL[channel.platform]);
  const state = stateOf(channel, t);
  const reason = UNSUPPORTED_REASON[channel.platform];
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid={`dm-channel-${channel.platform}`}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <PlatformIcon platform={channel.platform} />
            <Typography variant="subtitle1" component="h2" sx={{ flex: 1 }}>
              {name}
            </Typography>
            <Chip size="small" color={state.color} label={state.label} />
          </Stack>
          {!channel.supported && reason && (
            <Typography variant="body2" color="text.secondary">
              {t(reason)}
            </Typography>
          )}
          {channel.supported && (
            <>
              <Typography variant="body2" color="text.secondary">
                {t('marketing.chats.counts', { vars: { unread: channel.unread, open: channel.open } })}
              </Typography>
              {channel.accounts.length === 0 && <Typography variant="body2">{t('marketing.chats.noAccounts')}</Typography>}
              {channel.accounts.map((account) => (
                <AccountLine key={account.id} account={account} />
              ))}
              <CapabilityChips channel={channel} />
              <DuncitButton
                component={RouterLink}
                to={channel.enabled ? dmPath(channel.platform) : SOCIAL_ACCOUNTS_PATH}
                variant={channel.enabled ? 'contained' : 'outlined'}
              >
                {channel.enabled ? t('marketing.chats.openChat', { vars: { network: name } }) : t('marketing.chats.connect', { vars: { network: name } })}
              </DuncitButton>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
