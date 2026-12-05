import { Box } from '@mui/material';

interface Props {
  /** The field's hint, or its error when it has one. */
  text: string;
  /** What sits at the right: characters used of the limit, or how many are still needed. */
  count: string;
  /** Warns (error ink) as the count nears or passes its limit. */
  warn?: boolean;
}

/** A text field's helper line with its count at the right, so a limit is seen
 * while typing rather than only once it is broken (the hint used to vanish
 * behind the error exactly then). Native twin: the count row in PodBasicsCards. */
export default function HelperWithCount({ text, count, warn = false }: Readonly<Props>) {
  return (
    <Box component="span" sx={{ display: 'flex', gap: 1, justifyContent: 'space-between' }}>
      <span>{text}</span>
      {count && (
        <Box component="span" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', color: warn ? 'error.main' : 'text.secondary' }}>
          {count}
        </Box>
      )}
    </Box>
  );
}
