import { Box } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { AskOrbState } from '@duncit/utils';
import OrbFrame from './OrbFrame';

const SIZE = 32;

/**
 * The small mark beside each of the assistant's answers. Only the answer being
 * thought about, written or read aloud is a living orb; one at rest is a still
 * mark, so a long chat draws nothing it does not need. Native twin: AskAvatar.
 */
export default function AssistantAvatar({ state = null }: Readonly<{ state?: AskOrbState | null }>) {
  if (state) return <OrbFrame state={state} size={SIZE} halo={false} testId="ask-duncit-avatar-orb" />;
  return (
    <Box aria-hidden="true" sx={{ width: SIZE, height: SIZE, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: 'primary.contrastText' }}>
      <AutoAwesomeIcon fontSize="small" />
    </Box>
  );
}
