import { Avatar, Box, Chip, Stack, Tooltip, Typography } from '@mui/material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../PlatformIcon';
import { STATUS_COLORS, STATUS_LABEL, VIA_LABEL } from '../copy';
import type { SocialAccount } from '../queries';
import { ExpiryChip, HealthLine, MessagingLine } from './AccountHealth';
import AccountProfile from './AccountProfile';

/** The app the account posts and messages through, as its row names it; `missing` when that app was removed or switched off. */
export interface AccountApp {
  name: string;
  missing: boolean;
}

interface Props {
  account: SocialAccount;
  /** Shown only when it matters: several apps on the network, or the account's app is gone. */
  app?: AccountApp | null;
  onSync: (account: SocialAccount) => Promise<void>;
  onReconnect: () => Promise<void>;
  onSetOwner: (account: SocialAccount) => void;
  onDisconnect: (account: SocialAccount) => void;
}

/**
 * Meta accounts can be reconnected while healthy: renewing the token or adding
 * a permission in place keeps the account row, its inbox and its history —
 * Disconnect then Connect would delete them and start a new account.
 */
const RECONNECT_IN_PLACE = new Set(['FACEBOOK', 'INSTAGRAM']);

/** One connected Page, channel or profile: who it is, who answers for it, how it is doing, and what can be done to it. */
export default function AccountRow({ account, app, onSync, onReconnect, onSetOwner, onDisconnect }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const expired = account.status === 'EXPIRED';
  const synced = account.last_synced_at
    ? t('marketing.social.lastSynced', { vars: { when: formatDateTime(account.last_synced_at) } })
    : t('marketing.social.notSyncedYet');
  const facts = [
    account.handle,
    `${t('marketing.social.followers')}: ${account.followers.toLocaleString(locale)}`,
    synced,
  ].filter(Boolean);
  const owner = account.owner_name
    ? t('marketing.social.owner', { vars: { name: account.owner_name } })
    : t('marketing.social.noOwner');

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ py: 1.5, alignItems: { sm: 'center' } }}
      data-testid={`social-account-${account.id}`}
    >
      <Avatar src={account.avatar_url || undefined} alt="" sx={{ width: 40, height: 40 }}>
        <PlatformIcon platform={account.platform} fontSize="small" />
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <PlatformIcon platform={account.platform} fontSize="small" sx={{ color: 'text.secondary' }} />
          <Typography variant="body1" sx={{ fontWeight: 600 }} noWrap>
            {account.name}
          </Typography>
          <StatusChip status={account.status} colorMap={STATUS_COLORS} label={t(STATUS_LABEL[account.status])} />
          <ExpiryChip days={account.token_expires_in_days} />
          {account.flagged_open > 0 && (
            <Chip size="small" color="error" variant="outlined" label={t('marketing.social.toReview', { count: account.flagged_open })} />
          )}
        </Stack>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
          {facts.join(' · ')}
        </Typography>
        <AccountProfile account={account} />
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid={`social-via-${account.id}`}>
          {t(VIA_LABEL[account.provider])}
        </Typography>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid={`social-owner-line-${account.id}`}>
          {owner}
        </Typography>
        {app && !app.missing && (
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid={`social-app-line-${account.id}`}>
            {t('marketing.social.appLine', { vars: { name: app.name } })}
          </Typography>
        )}
        {app?.missing && (
          <Typography variant="caption" component="p" sx={{ color: 'warning.main' }} role="status" data-testid={`social-app-missing-${account.id}`}>
            {t('marketing.social.appRemoved')}
          </Typography>
        )}
        <HealthLine account={account} />
        <MessagingLine account={account} onReconnect={onReconnect} />
        {account.status !== 'CONNECTED' && account.last_error && (
          <Typography variant="caption" component="p" sx={{ color: 'error.main' }} role="status">
            {account.last_error}
          </Typography>
        )}
      </Box>
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
        {expired ? (
          <DuncitButton size="small" variant="contained" onClick={onReconnect} data-testid={`social-reconnect-${account.id}`}>
            {t('marketing.social.reconnect')}
          </DuncitButton>
        ) : (
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<SyncIcon />}
            onClick={() => onSync(account)}
            data-testid={`social-sync-${account.id}`}
          >
            {t('marketing.social.syncNow')}
          </DuncitButton>
        )}
        {!expired && RECONNECT_IN_PLACE.has(account.platform) && (
          <Tooltip title={t('marketing.social.reconnectOf', { vars: { name: account.name } })}>
            <DuncitIconButton size="small" onClick={onReconnect} data-testid={`social-reconnect-keep-${account.id}`}>
              <AutorenewIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        )}
        {/* The tooltip IS the accessible name (MUI writes it onto the child), so it names the account. */}
        <Tooltip title={t('marketing.social.setOwnerOf', { vars: { name: account.name } })}>
          <DuncitIconButton size="small" onClick={() => onSetOwner(account)} data-testid={`social-owner-${account.id}`}>
            <ManageAccountsIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
        {account.profile_url && (
          <Tooltip title={t('marketing.social.openProfileOf', { vars: { name: account.name } })}>
            <DuncitIconButton
              size="small"
              component="a"
              href={account.profile_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <OpenInNewIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        )}
        <Tooltip title={t('marketing.social.disconnectOf', { vars: { name: account.name } })}>
          <DuncitIconButton
            size="small"
            onClick={() => onDisconnect(account)}
            data-testid={`social-disconnect-${account.id}`}
          >
            <LinkOffIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
      </Stack>
    </Stack>
  );
}
