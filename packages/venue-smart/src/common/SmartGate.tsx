import type { ReactNode } from 'react';
import Busy from './Busy';
import { useSmartFlags, type SmartFlags } from './flags';
import SwitchedOff from './SwitchedOff';

interface Props {
  /** Whether this tool's flag (or flags) are on. */
  on: (isOn: SmartFlags['isOn']) => boolean;
  /** The tool's test-id root: `<id>-loading`, `<id>-off`. */
  testId: string;
  /** The tool itself, given the flag reader for the parts behind their own flags. */
  children: (isOn: SmartFlags['isOn']) => ReactNode;
}

/**
 * A Venue Smart tool behind its flags: a spinner while the flag list loads,
 * the calm switched-off notice while the flag is off (and nothing is asked of
 * the server), or the tool.
 */
export default function SmartGate({ on, testId, children }: Readonly<Props>) {
  const { pending, isOn } = useSmartFlags();
  if (pending) return <Busy testId={testId} />;
  if (!on(isOn)) return <SwitchedOff testId={testId} />;
  return <>{children(isOn)}</>;
}
