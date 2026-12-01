import { useState } from 'react';
import { Divider, Link, Stack, Typography } from '@mui/material';
import InsightsIcon from '@mui/icons-material/Insights';
import LinkIcon from '@mui/icons-material/Link';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialMessage } from '../../inbox-page/dm.queries';
import LinkInsightsDialog from '../thread/LinkInsightsDialog';
import DetailsSection from './DetailsSection';
import { sharedLinks, type SharedLink } from './shared-items';

function LinkRow({ link, onInsights }: Readonly<{ link: SharedLink; onInsights: (messageId: string) => void }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const last = link.last_clicked_at ? t('marketing.chats.lastClick', { vars: { at: formatDateTime(link.last_clicked_at) } }) : t('marketing.chats.neverClicked');
  return (
    <Stack spacing={0.5} data-testid={`chat-link-${link.id}`}>
      <Link href={link.short_url} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {link.short_url}
      </Link>
      <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {link.url}
      </Typography>
      <Typography variant="caption">
        {t('marketing.chats.linkClicks', { count: link.clicks })}. {last}
      </Typography>
      <DuncitButton size="small" startIcon={<InsightsIcon />} onClick={() => onInsights(link.messageId)} sx={{ alignSelf: 'flex-start' }} data-testid={`chat-link-insights-${link.id}`}>
        {t('marketing.chats.linkInsights')}
      </DuncitButton>
    </Stack>
  );
}

/** Every tracked link sent in the chat, how often each was opened, and who opened it. */
export default function LinksSection({ messages }: Readonly<{ messages: readonly SocialMessage[] }>) {
  const { t } = useTranslation();
  const [insightsOf, setInsightsOf] = useState<string | null>(null);
  const links = sharedLinks(messages);
  const clicks = links.reduce((sum, link) => sum + link.clicks, 0);
  return (
    <DetailsSection
      name="links"
      title={t('marketing.chats.linksSection')}
      summary={links.length > 0 ? t('marketing.chats.linksSummary', { vars: { links: links.length, clicks } }) : t('marketing.chats.noLinks')}
      icon={<LinkIcon fontSize="small" />}
    >
      {links.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.chats.linksHint')}
        </Typography>
      ) : (
        <Stack spacing={1.5} divider={<Divider flexItem />}>
          {links.map((link) => (
            <LinkRow key={link.id} link={link} onInsights={setInsightsOf} />
          ))}
        </Stack>
      )}
      {insightsOf && <LinkInsightsDialog messageId={insightsOf} onClose={() => setInsightsOf(null)} />}
    </DetailsSection>
  );
}
