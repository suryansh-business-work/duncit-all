import { useId } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, LinearProgress, Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import BreakdownCard from '../../short-links-page/detail/BreakdownCard';
import LinkClicksTable from './LinkClicksTable';
import { SOCIAL_CHAT_LINK_INSIGHTS, type SocialChatLinkInsight } from '../queries';

function Insight({ messageId, insight }: Readonly<{ messageId: string; insight: SocialChatLinkInsight }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { link, stats } = insight;
  const last = link.last_clicked_at ? t('marketing.chats.lastClick', { vars: { at: formatDateTime(link.last_clicked_at) } }) : t('marketing.chats.neverClicked');
  const none = t('marketing.chats.noClicksYet');
  return (
    <Stack spacing={1.5} data-testid={`chat-insight-${link.id}`}>
      <Typography variant="subtitle2" component="h3" sx={{ overflowWrap: 'anywhere' }}>
        {link.short_url}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {link.url}
      </Typography>
      <Typography variant="body2">
        {t('marketing.chats.clickCounts', { vars: { clicks: link.clicks, visitors: stats.unique_visitors } })} {last}
      </Typography>
      <LinkClicksTable messageId={messageId} linkId={link.id} />
      <Grid container spacing={1}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <BreakdownCard title={t('marketing.chats.countries')} rows={stats.countries} emptyText={none} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <BreakdownCard title={t('marketing.chats.devices')} rows={stats.devices} emptyText={none} />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <BreakdownCard title={t('marketing.chats.openedFrom')} rows={stats.platforms} emptyText={none} />
        </Grid>
      </Grid>
      <Link component={RouterLink} to={`/short-links/${link.id}`}>
        {t('marketing.chats.fullAnalytics')}
      </Link>
    </Stack>
  );
}

/** Who opened the links in one message: click by click, how often, from where and on what. */
export default function LinkInsightsDialog({ messageId, onClose }: Readonly<{ messageId: string; onClose: () => void }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { data, loading, error } = useQuery<{ socialChatLinkInsights: SocialChatLinkInsight[] }>(SOCIAL_CHAT_LINK_INSIGHTS, {
    variables: { message_id: messageId },
    fetchPolicy: 'network-only',
  });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg" aria-labelledby={titleId} data-testid="chat-insights">
      <DialogTitle id={titleId}>{t('marketing.chats.linkInsights')}</DialogTitle>
      <DialogContent>
        {loading && <LinearProgress aria-label={t('marketing.chats.loading')} />}
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        <Stack spacing={2} divider={<Divider flexItem />}>
          {data?.socialChatLinkInsights.map((insight) => (
            <Insight key={insight.link.id} messageId={messageId} insight={insight} />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
