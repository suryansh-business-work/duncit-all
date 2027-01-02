import type { AskOrbState } from '@duncit/utils';

import { OrbView } from './OrbView';

const SIZE = 168;

/** The assistant's picture on the opening screen: the living orb. Web twin: AskOrb. */
export function AskOrb({ state = 'idle' }: Readonly<{ state?: AskOrbState }>) {
  return <OrbView state={state} size={SIZE} testID="ask-duncit-orb" />;
}
