import { Stack, Typography } from '@mui/material';
import { CodeBlock } from '@duncit/ui';
import { prettyJson } from '../../lib/format';

/** One piece of data, named. Nothing is drawn for an empty one. */
export default function DataBlock({ label, json }: Readonly<{ label: string; json: string }>) {
  const text = prettyJson(json);
  if (!text || text === '{}') return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="overline">{label}</Typography>
      <CodeBlock code={text} />
    </Stack>
  );
}
