import { Box } from '@mui/material';
import { tokens } from '@duncit/theme';
import { prettyJson } from '../shared';

/** A JSON answer laid out to read, scrolling inside its own box. */
export default function JsonBlock({ json, label }: Readonly<{ json: string | null | undefined; label: string }>) {
  return (
    <Box
      component="pre"
      aria-label={label}
      tabIndex={0}
      sx={{ m: 0, p: 1.5, maxHeight: 480, overflow: 'auto', bgcolor: 'action.hover', borderRadius: 1, fontFamily: tokens.font.mono, fontSize: tokens.font.size.body2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
    >
      {prettyJson(json)}
    </Box>
  );
}
