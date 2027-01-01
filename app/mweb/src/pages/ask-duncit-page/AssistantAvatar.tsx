import { Box } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

/** The small mark beside each of the assistant's answers. Decorative. Native twin: AskAvatar. */
export default function AssistantAvatar() {
  return (
    <Box aria-hidden="true" sx={{ width: 32, height: 32, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: 'primary.contrastText' }}>
      <AutoAwesomeIcon fontSize="small" />
    </Box>
  );
}
