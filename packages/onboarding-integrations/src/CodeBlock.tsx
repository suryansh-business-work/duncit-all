import { Box } from '@mui/material';

/** A read-only, scrollable code block for request and response examples. */
export default function CodeBlock({ text, label }: Readonly<{ text: string; label?: string }>) {
  return (
    <Box
      component="pre"
      tabIndex={0}
      aria-label={label}
      sx={{
        m: 0,
        mt: 1,
        p: 1.5,
        maxHeight: 320,
        overflow: 'auto',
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
