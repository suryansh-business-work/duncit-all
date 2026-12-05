import { useState } from 'react';
import { Box, Paper } from '@mui/material';
import { useTranslation } from '../i18n';
import type { AutomationChannel, AutomationFlow, AutomationOptions, WhatsappBotProvider } from '../types';
import { useFlowNumbers } from '../bot/useBotNumbers';
import { useBuilderFlow } from './useBuilderFlow';
import BuilderToolbar, { type SidePanelKind } from './BuilderToolbar';
import FlowCanvas from './FlowCanvas';
import NodePalette from './NodePalette';
import SidePanel from './SidePanel';
import RunContactDialog from './RunContactDialog';

interface Props {
  flow: AutomationFlow;
  options: AutomationOptions;
  channel: AutomationChannel;
  provider: WhatsappBotProvider | null;
  onBack: () => void;
}

/** The builder once its flow and options are in: toolbar, palette, canvas and side panel. */
export default function BuilderFrame({ flow, options, channel, provider, onBack }: Readonly<Props>) {
  const { t } = useTranslation();
  const state = useBuilderFlow(flow, channel);
  const { graph, current } = state;
  const numbers = useFlowNumbers(provider, current.numbers);
  const [panel, setPanel] = useState<SidePanelKind>('inspector');
  const [fullScreen, setFullScreen] = useState(false);
  const [runNowOpen, setRunNowOpen] = useState(false);

  const frameSx = fullScreen
    ? { position: 'fixed' as const, inset: 0, zIndex: (theme: { zIndex: { modal: number } }) => theme.zIndex.modal, bgcolor: 'background.default' }
    : { height: 'calc(100dvh - 150px)', minHeight: 560 };

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', borderRadius: 2, overflow: 'hidden', ...frameSx }} data-testid="automation-builder">
      <BuilderToolbar
        name={state.name}
        status={state.status}
        issueCount={state.issueCount}
        dirty={state.dirty}
        saving={state.saving}
        changingStatus={state.changingStatus}
        panel={panel}
        showBotSettings={provider !== null}
        onNameChange={state.setName}
        onBack={onBack}
        onSave={state.onSave}
        onToggleActive={state.onToggleActive}
        onRunNow={() => setRunNowOpen(true)}
        onPanel={setPanel}
      />
      <Box sx={{ display: 'flex', flex: 1, minHeight: 0, borderTop: '1px solid', borderColor: 'divider' }}>
        <Box component="aside" aria-label={t('ai.automation.builder.palette')} sx={{ width: 250, flexShrink: 0, overflowY: 'auto', borderRight: '1px solid', borderColor: 'divider' }}>
          <NodePalette nodeKinds={options.node_kinds} onAdd={(kind) => graph.addNode(kind)} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <FlowCanvas graph={graph} fullScreen={fullScreen} onToggleFullScreen={() => setFullScreen((value) => !value)} />
        </Box>
        <Box component="aside" aria-label={t('ai.automation.builder.inspectorTitle')} sx={{ width: 380, flexShrink: 0, overflowY: 'auto', borderLeft: '1px solid', borderColor: 'divider' }}>
          <SidePanel
            panel={panel}
            flow={current}
            channel={channel}
            provider={provider}
            options={options}
            numbers={numbers}
            selected={graph.selected}
            nodes={graph.nodes}
            edges={graph.edges}
            onChange={graph.updateConfig}
            onRemove={graph.removeNode}
            onConnect={graph.connect}
            onDisconnect={graph.disconnect}
            onIssues={state.onIssues}
            onBotSaved={state.onBotSaved}
            onClosePanel={() => setPanel('inspector')}
          />
        </Box>
      </Box>
      <RunContactDialog
        open={runNowOpen}
        flowId={flow.id}
        channel={channel}
        numbers={numbers}
        onClose={() => setRunNowOpen(false)}
        onStarted={() => setPanel('runs')}
      />
    </Paper>
  );
}
