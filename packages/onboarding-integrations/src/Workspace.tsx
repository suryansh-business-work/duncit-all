import { useMemo, type ComponentType } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { createLogger } from '@duncit/logs';
import { DuncitErrorBoundary } from '@duncit/ui';

import { useTranslation } from './i18n';
import ApiCataloguePanel from './api/ApiCataloguePanel';
import IntegrationsPanel from './integrations/IntegrationsPanel';
import CallbackHooksPanel from './hooks/CallbackHooksPanel';
import ChannelsPanel from './channels/ChannelsPanel';
import HealthPanel from './health/HealthPanel';

/** configureLogs stamps the portal key on each row, so one logger serves both host portals. */
const logger = createLogger('portal');

export const WORKSPACE_TABS = ['api', 'integrations', 'hooks', 'channels', 'health'] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

const PANELS: Readonly<Record<WorkspaceTab, ComponentType>> = {
  api: ApiCataloguePanel,
  integrations: IntegrationsPanel,
  hooks: CallbackHooksPanel,
  channels: ChannelsPanel,
  health: HealthPanel,
};

interface Props {
  /** Which tabs to show, in order. The Developers portal leaves out `channels`. */
  tabs?: readonly WorkspaceTab[];
  title: string;
  subtitle: string;
  idPrefix?: string;
}

/**
 * Onboarding › Settings › APIs & Integrations, and the Developers portal's
 * Onboarding API page: one workspace, tabs in the URL (?selectedtab=), each
 * panel behind its own error boundary so one failure never takes the others.
 */
export default function OnboardingIntegrationsWorkspace({ tabs = WORKSPACE_TABS, title, subtitle, idPrefix = 'onboarding-integrations' }: Readonly<Props>) {
  const { t } = useTranslation();
  const items = useMemo(() => tabs.map((value) => ({ value, label: t(`onboardingIntegrations.tabs.${value}`), testId: `oi-tab-${value}` })), [tabs, t]);
  const state = useTabParam<WorkspaceTab>({ items, fallback: tabs[0] });
  const Panel = PANELS[state.value];

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {subtitle}
        </Typography>
      </Box>
      <DuncitTabs {...state} idPrefix={idPrefix} variant="scrollable" allowScrollButtonsMobile />
      <Box {...tabPanelProps(idPrefix, state.value)}>
        <DuncitErrorBoundary logger={logger} surface="portal" scope="page" resetKey={state.value}>
          <Panel />
        </DuncitErrorBoundary>
      </Box>
    </Stack>
  );
}
