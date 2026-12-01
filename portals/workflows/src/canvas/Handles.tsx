import type { CSSProperties } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Box, Stack, Typography, useTheme } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { edgeColor, exitLabel } from './look';
import type { StepData } from './graph';

const dot = (color: string, paper: string): CSSProperties => ({ width: 14, height: 14, background: color, border: `2px solid ${paper}` });

export function InHandle() {
  const theme = useTheme();
  const { t } = useTranslation();
  return <Handle type="target" position={Position.Left} style={dot(theme.palette.text.secondary, theme.palette.background.paper)} aria-label={t('workflows.exit.next')} />;
}

/** The exits down a card's right edge: one bare dot, or a dot beside its own word. */
export function OutHandles({ data }: Readonly<{ data: StepData }>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { exits, config } = data;
  const paper = theme.palette.background.paper;
  if (exits.length === 1) {
    return <Handle type="source" position={Position.Right} id={exits[0]} style={dot(edgeColor(theme, exits[0]), paper)} aria-label={exitLabel(exits[0], config, t)} />;
  }
  return (
    <Stack spacing={0.5} sx={{ mt: 1, alignItems: 'flex-end' }}>
      {exits.map((exit) => (
        <Box key={exit} sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {exitLabel(exit, config, t)}
          </Typography>
          <Handle
            type="source"
            position={Position.Right}
            id={exit}
            aria-label={exitLabel(exit, config, t)}
            style={{ ...dot(edgeColor(theme, exit), paper), position: 'relative', top: 'auto', right: -22, transform: 'none' }}
          />
        </Box>
      ))}
    </Stack>
  );
}
