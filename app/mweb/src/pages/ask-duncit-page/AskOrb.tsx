import type { AskOrbState } from '@duncit/utils';
import OrbFrame from './OrbFrame';

const SIZE = 168;

/** The assistant's picture on the opening screen: the living orb. Native twin: AskOrb. */
export default function AskOrb({ state = 'idle' }: Readonly<{ state?: AskOrbState }>) {
  return <OrbFrame state={state} size={SIZE} testId="ask-duncit-orb" />;
}
