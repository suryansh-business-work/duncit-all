import { Avatar, Card, CardActions, CardContent, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import PlatformIcon from '../../../social-accounts-page/PlatformIcon';
import { PLATFORM_LABEL } from '../../../social-accounts-page/copy';
import { BLOCK_NOTE, SOURCE_NOTE } from '../copy';
import type { SocialFollowerAccount } from '../queries';

interface Props {
  account: SocialFollowerAccount;
  canManage: boolean;
  onRead: (id: string) => Promise<void>;
  onImport: (id: string) => void;
}

/** How this account's followers become known, and what stops reading them. */
function notesOf(account: SocialFollowerAccount, t: Translate): string[] {
  const source = account.platform === 'YOUTUBE' ? 'marketing.followers.sourceYoutube' : SOURCE_NOTE[account.list_source];
  const { block } = account;
  if (!block || block === 'FILE_ONLY') return [t(source)];
  return [t(source), t(BLOCK_NOTE[block], { vars: { permission: account.missing_permission ?? '' } })];
}

/** When the list was last updated, or why that failed. */
function lastReadOf({ last_read: read, reading }: SocialFollowerAccount, t: Translate, formatDateTime: (value: string) => string): string {
  if (reading) return t('marketing.followers.updating');
  if (!read?.finished_at) return t('marketing.followers.neverRead');
  if (read.status === 'FAILED') return t('marketing.followers.lastFailed', { vars: { error: read.error } });
  return t('marketing.followers.lastRead', { vars: { when: formatDateTime(read.finished_at) } });
}

/** One account: the network's own count beside how many of them are known here, which is not the same number. */
export default function AccountCard({ account, canManage, onRead, onImport }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const failed = account.last_read?.status === 'FAILED' && !account.reading;
  // `count` would replace the formatted number, so the form of the sentence is picked here.
  const followsKey = account.followers === 1 ? 'marketing.followers.followsCount.one' : 'marketing.followers.followsCount.other';
  const follows = t(followsKey, { vars: { count: account.followers.toLocaleString(locale) } });
  const counts = [
    t('marketing.followers.listedCount', { vars: { count: account.listed.toLocaleString(locale) } }),
    ...(account.can_message ? [t('marketing.followers.reachableCount', { vars: { count: account.reachable.toLocaleString(locale) } })] : []),
    ...(account.left_30_days > 0 ? [t('marketing.followers.leftCount', { vars: { count: account.left_30_days.toLocaleString(locale) } })] : []),
  ];
  return (
    <Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }} data-testid={`follower-account-${account.id}`}>
      <CardContent sx={{ flex: 1 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Avatar src={account.avatar_url || undefined} alt="" />
            <Stack sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="subtitle1" component="h2" noWrap>
                {account.name}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                <PlatformIcon platform={account.platform} fontSize="small" />
                <Typography variant="caption">{t(PLATFORM_LABEL[account.platform])}</Typography>
              </Stack>
            </Stack>
          </Stack>
          <Typography variant="body1">{follows}</Typography>
          <Stack component="ul" spacing={0.25} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {counts.map((line) => (
              <Typography key={line} component="li" variant="body2" color="text.secondary">
                {line}
              </Typography>
            ))}
          </Stack>
          {notesOf(account, t).map((line) => (
            <Typography key={line} variant="caption" color="text.secondary">
              {line}
            </Typography>
          ))}
          <Typography variant="caption" color={failed ? 'error' : 'text.secondary'} role="status" sx={{ overflowWrap: 'anywhere' }}>
            {lastReadOf(account, t, formatDateTime)}
          </Typography>
        </Stack>
      </CardContent>
      {canManage && (
        <CardActions>
          {account.block !== 'FILE_ONLY' && (
            <DuncitButton
              size="small"
              startIcon={<RefreshIcon />}
              loading={account.reading}
              disabled={account.block !== null}
              onClick={() => onRead(account.id)}
              data-testid={`follower-read-${account.id}`}
            >
              {t('marketing.followers.updateList')}
            </DuncitButton>
          )}
          {account.platform !== 'YOUTUBE' && (
            <DuncitButton size="small" startIcon={<UploadFileIcon />} disabled={account.reading} onClick={() => onImport(account.id)} data-testid={`follower-import-${account.id}`}>
              {t('marketing.followers.addFile')}
            </DuncitButton>
          )}
        </CardActions>
      )}
    </Card>
  );
}
