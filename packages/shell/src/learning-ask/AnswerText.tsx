import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { blocksOf, type Inline } from './answerBlocks';

function Runs({ runs }: Readonly<{ runs: readonly Inline[] }>) {
  return (
    <>
      {runs.map((run, index) => {
        const key = `${run.kind}-${index}`;
        if (run.kind === 'bold') return <strong key={key}>{run.text}</strong>;
        if (run.kind === 'code') {
          return (
            <Box key={key} component="code" sx={{ px: 0.5, borderRadius: 0.5, bgcolor: 'action.hover', fontFamily: 'monospace' }}>
              {run.text}
            </Box>
          );
        }
        return <span key={key}>{run.text}</span>;
      })}
    </>
  );
}

/**
 * An answer's words, shown as text: paragraphs, lists, bold and code. Whatever
 * the model (or a transcript it quoted) wrote, HTML and links included, is a
 * text node here and never markup.
 */
export default function AnswerText({ text }: Readonly<{ text: string }>) {
  const blocks = useMemo(() => blocksOf(text), [text]);
  return (
    <Box data-testid="learning-ask-answer" sx={{ overflowWrap: 'anywhere', '& > * + *': { mt: 1 } }}>
      {blocks.map((block, index) => {
        const key = `${block.kind}-${index}`;
        if (block.kind === 'p') {
          return (
            <Typography key={key} variant="body2" sx={{ whiteSpace: 'pre-line' }}>
              <Runs runs={block.inline} />
            </Typography>
          );
        }
        const items = block.items.map((item, itemIndex) => (
          <Typography key={`${key}-${itemIndex}`} component="li" variant="body2">
            <Runs runs={item} />
          </Typography>
        ));
        return block.kind === 'ol' ? (
          <Box key={key} component="ol" start={block.start} sx={{ m: 0, pl: 3 }}>
            {items}
          </Box>
        ) : (
          <Box key={key} component="ul" sx={{ m: 0, pl: 3 }}>
            {items}
          </Box>
        );
      })}
    </Box>
  );
}
