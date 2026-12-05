import type { AutomationChannel, AutomationOptions, NodeData } from '../../types';

/** Exit renames that travel with a settings change: old handle → new handle, or null to drop its arrow. */
export type ExitMap = Readonly<Record<string, string | null>>;

/** What every step's settings component receives. */
export interface ConfigProps {
  nodeId: string;
  channel: AutomationChannel;
  config: NodeData;
  options: AutomationOptions;
  onChange: (config: NodeData, exitMap?: ExitMap) => void;
}
