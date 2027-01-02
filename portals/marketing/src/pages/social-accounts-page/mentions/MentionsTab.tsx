import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { notify } from '@duncit/dialogs';
import { PageIntro } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { mentionColumns, mentionText } from './mentionColumns';
import { SOCIAL_MENTIONS, type SocialMention } from './mentions.queries';

/** The most the server lists in one go (social.mentions.ts). */
const MENTION_LIMIT = 200;
const getRowId = (row: SocialMention) => row.id;

/**
 * Social Accounts › Mentions: everyone who @mentioned one of our Instagram
 * accounts in a post or a comment, newest first, as Instagram's mentions
 * webhook reports them. Each opens on Instagram, where the reply happens.
 */
export default function MentionsTab() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const mentions = useQuery<{ socialMentions: SocialMention[] }>(SOCIAL_MENTIONS, { variables: { limit: MENTION_LIMIT }, fetchPolicy: 'cache-and-network' });
  const columns = useMemo(() => mentionColumns(t, formatDateTime), [t, formatDateTime]);
  const rows = mentions.data?.socialMentions;
  const fetchRows = useMemo(
    () => clientTableFetch(rows ?? [], (row: SocialMention) => `${row.account_name} ${row.username} ${mentionText(t, row)}`, columns),
    [rows, columns, t]
  );
  const refresh = () => {
    mentions.refetch().catch((err: unknown) => notify(parseApiError(err), 'error'));
  };

  return (
    <Stack spacing={2} data-testid="mentions-tab">
      <PageIntro id="marketing.socialMentions" summary={t('marketing.socialMentions.intro')} dismissible />
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Typography variant="h6" component="h2">
          {t('marketing.socialMentions.title')}
        </Typography>
        <DuncitButton startIcon={<RefreshIcon />} onClick={refresh} data-testid="mentions-refresh">
          {t('marketing.socialMentions.refresh')}
        </DuncitButton>
      </Stack>
      {mentions.error && <Alert severity="error">{parseApiError(mentions.error)}</Alert>}
      <DuncitTable<SocialMention>
        tableId="marketing-social-mentions"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        defaultSort={{ field: 'mentioned_at', dir: 'desc' }}
        searchPlaceholder={t('marketing.socialMentions.search')}
        emptyText={t(mentions.loading ? 'marketing.socialMentions.loading' : 'marketing.socialMentions.empty')}
        ariaLabel={t('marketing.socialMentions.title')}
      />
    </Stack>
  );
}
