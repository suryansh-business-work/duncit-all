import type { SimulatorLogCategory } from '@duncit/gql-types';
import type { KeyMap } from '../shared/labels';

export const LOG_KEY: KeyMap = {
  AUTHENTICATION: 'simulatorAdmin.logs.tab.authentication',
  CREDENTIAL_USAGE: 'simulatorAdmin.logs.tab.credentials',
  SESSION: 'simulatorAdmin.logs.tab.session',
  INTERACTION: 'simulatorAdmin.logs.tab.interaction',
  AUTOMATION: 'simulatorAdmin.logs.tab.automation',
  CONSOLE: 'simulatorAdmin.logs.tab.console',
  NETWORK: 'simulatorAdmin.logs.tab.network',
  RECORDING: 'simulatorAdmin.logs.tab.recording',
  VIDEO: 'simulatorAdmin.logs.tab.video',
  MCP: 'simulatorAdmin.logs.tab.mcp',
  SECURITY: 'simulatorAdmin.logs.tab.security',
  PUBLISHING: 'simulatorAdmin.logs.tab.publishing',
};

const CATEGORIES: readonly SimulatorLogCategory[] = [
  'AUTHENTICATION',
  'CREDENTIAL_USAGE',
  'SESSION',
  'INTERACTION',
  'AUTOMATION',
  'CONSOLE',
  'NETWORK',
  'RECORDING',
  'VIDEO',
  'MCP',
  'SECURITY',
  'PUBLISHING',
];

/** The tamper-evident logs: they have a permission of their own. */
const SECURITY_CATEGORIES: ReadonlySet<SimulatorLogCategory> = new Set(['AUTHENTICATION', 'CREDENTIAL_USAGE', 'MCP', 'SECURITY']);

/** The logs somebody may open. */
export const categoriesFor = (security: boolean): readonly SimulatorLogCategory[] =>
  CATEGORIES.filter((category) => security || !SECURITY_CATEGORIES.has(category));

/** A line's data as readable JSON; text that is not JSON is shown as it came. */
export function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/** True when a line carries data worth showing. */
export const hasData = (raw: string): boolean => raw !== '' && raw !== '{}';
