import type { Edge } from '@xyflow/react';
import type { CanvasNode } from '../graph-io';
import type { AutomationChannel, AutomationFlow, AutomationOptions, BotNumber, FlowIssue, NodeData, WhatsappBotProvider } from '../types';
import type { SidePanelKind } from './BuilderToolbar';
import type { ExitMap } from './inspector/config-props';
import NodeInspector from './inspector/NodeInspector';
import TestChatPanel from '../test-chat/TestChatPanel';
import RunsPanel from '../runs/RunsPanel';
import BotSettingsPanel from '../bot/BotSettingsPanel';
import PanelBoundary from './PanelBoundary';

interface Props {
  panel: SidePanelKind;
  /** The flow as last saved. */
  flow: AutomationFlow;
  channel: AutomationChannel;
  provider: WhatsappBotProvider | null;
  options: AutomationOptions;
  numbers: readonly BotNumber[];
  selected: CanvasNode | null;
  nodes: readonly CanvasNode[];
  edges: readonly Edge[];
  onChange: (id: string, config: NodeData, exitMap?: ExitMap) => void;
  onRemove: (id: string) => void;
  onConnect: (source: string, handle: string, target: string) => void;
  onDisconnect: (source: string, handle: string) => void;
  onIssues: (issues: FlowIssue[]) => void;
  onBotSaved: (flow: AutomationFlow) => void;
  onClosePanel: () => void;
}

function PanelContent(props: Readonly<Props>) {
  const { panel, flow, channel, provider, options, numbers, selected, nodes, edges, onIssues, onClosePanel } = props;
  if (panel === 'test') {
    return <TestChatPanel flowId={flow.id} channel={channel} nodes={nodes} edges={edges} numbers={numbers} onIssues={onIssues} onClose={onClosePanel} />;
  }
  if (panel === 'runs') {
    return <RunsPanel flowId={flow.id} onClose={onClosePanel} />;
  }
  if (panel === 'bot' && provider) {
    return <BotSettingsPanel flow={flow} provider={provider} onSaved={props.onBotSaved} onClose={onClosePanel} />;
  }
  return (
    <NodeInspector
      node={selected}
      nodes={nodes}
      edges={edges}
      channel={channel}
      options={options}
      onChange={props.onChange}
      onRemove={props.onRemove}
      onConnect={props.onConnect}
      onDisconnect={props.onDisconnect}
    />
  );
}

/** The right column: the step inspector, the test chat, the run history or the bot settings — one at a time. */
export default function SidePanel(props: Readonly<Props>) {
  return (
    <PanelBoundary resetKey={`${props.panel}:${props.selected?.id ?? ''}`}>
      <PanelContent {...props} />
    </PanelBoundary>
  );
}
