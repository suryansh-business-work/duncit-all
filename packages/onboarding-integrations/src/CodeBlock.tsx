import { Box } from '@mui/material';

/** A read-only code block for request and response examples; long text wraps, so the drawer or page around it scrolls and nothing here needs focus. */
export default function CodeBlock({ text, label }: Readonly<{ text: string; label?: string }>) {
  return (
    <Box
      component="pre"
      aria-label={label}
      sx={{
        m: 0,
        mt: 1,
        p: 1.5,
        borderRadius: 1,
        bgcolor: 'action.hover',
        fontFamily: 'monospace',
        fontSize: 'body2.fontSize',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      {text}
    </Box>
  );
}
