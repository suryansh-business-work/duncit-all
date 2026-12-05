import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router';
import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { logs } from '@duncit/logs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { DuncitErrorBoundary, PageHeader } from '@duncit/ui';
import { providerOfSlug } from './providers';
import SectionPanel, { SECTION_TABS, type SectionTab } from './SectionPanel';

const ID_PREFIX = 'agents-whatsapp';

const TAB_LABEL_KEYS: Readonly<Record<SectionTab, string>> = {
  bots: 'agents.whatsappBots.tabs.bots',
  numbers: 'agents.whatsappBots.tabs.numbers',
  sessions: 'agents.whatsappBots.tabs.sessions',
  logs: 'agents.whatsappBots.tabs.logs',
  mcp: 'agents.whatsappBots.tabs.mcp',
};

const HEADER_KEYS: Readonly<Record<WhatsappBotProvider, { title: string; subtitle: string }>> = {
  AISENSY: { title: 'agents.whatsappBots.aisensy.title', subtitle: 'agents.whatsappBots.aisensy.subtitle' },
  OPENWA: { title: 'agents.whatsappBots.openwa.title', subtitle: 'agents.whatsappBots.openwa.subtitle' },
};

/** One provider's WhatsApp bots: Bots, Numbers, Sessions, Logs and MCP logs, the open tab in the URL. */
function WhatsappSection({ provider }: Readonly<{ provider: WhatsappBotProvider }>) {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<SectionTab>[]>(() => SECTION_TABS.map((value) => ({ value, label: t(TAB_LABEL_KEYS[value]) })), [t]);
  const tabs = useTabParam<SectionTab>({ items, fallback: 'bots' });
  const header = HEADER_KEYS[provider];

  return (
    <Stack spacing={2} data-testid="agents-whatsapp-section">
      <PageHeader title={t(header.title)} subtitle={t(header.subtitle)} />
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} variant="scrollable" aria-label={t('agents.whatsappBots.tabs.label')} />
      <Box {...tabPanelProps(ID_PREFIX, tabs.value)}>
        <DuncitErrorBoundary logger={logs.portal.agents} surface="agents" resetKey={`${provider}:${tabs.value}`}>
          <SectionPanel provider={provider} tab={tabs.value} />
        </DuncitErrorBoundary>
      </Box>
    </Stack>
  );
}

/** `/whatsapp/:provider` — `aisensy` or `openwa`; any other slug goes home. */
export default function WhatsappSectionPage() {
  const { provider: slug } = useParams<{ provider: string }>();
  const provider = providerOfSlug(slug);
  if (!provider) return <Navigate to="/" replace />;
  return <WhatsappSection key={provider} provider={provider} />;
}
