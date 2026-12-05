import type { ReactElement } from 'react';
import { AutomationFlowsList } from '@duncit/automation-builder';
import { useTranslation } from '@duncit/app-settings';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { sectionPathOf } from './providers';
import AisensyNumbersTab from './numbers/aisensy/AisensyNumbersTab';
import OpenwaNumbersTab from './numbers/openwa/OpenwaNumbersTab';
import SessionsTab from './sessions/SessionsTab';
import LogsTab from './logs/LogsTab';
import McpLogsTab from './mcp/McpLogsTab';

export const SECTION_TABS = ['bots', 'numbers', 'sessions', 'logs', 'mcp'] as const;
export type SectionTab = (typeof SECTION_TABS)[number];

const BOTS_TITLE_KEYS: Readonly<Record<WhatsappBotProvider, string>> = {
  AISENSY: 'agents.whatsappBots.aisensy.botsTitle',
  OPENWA: 'agents.whatsappBots.openwa.botsTitle',
};

function BotsTab({ provider }: Readonly<{ provider: WhatsappBotProvider }>) {
  const { t } = useTranslation();
  return <AutomationFlowsList channel="WHATSAPP" provider={provider} basePath={`${sectionPathOf(provider)}/bots`} title={t(BOTS_TITLE_KEYS[provider])} />;
}

const NumbersTab = ({ provider }: Readonly<{ provider: WhatsappBotProvider }>) =>
  provider === 'AISENSY' ? <AisensyNumbersTab /> : <OpenwaNumbersTab />;

const PANELS: Readonly<Record<SectionTab, (provider: WhatsappBotProvider) => ReactElement>> = {
  bots: (provider) => <BotsTab provider={provider} />,
  numbers: (provider) => <NumbersTab provider={provider} />,
  sessions: (provider) => <SessionsTab provider={provider} />,
  logs: (provider) => <LogsTab provider={provider} />,
  mcp: () => <McpLogsTab />,
};

/** The open tab's content for one provider. */
export default function SectionPanel({ provider, tab }: Readonly<{ provider: WhatsappBotProvider; tab: SectionTab }>) {
  return PANELS[tab](provider);
}
