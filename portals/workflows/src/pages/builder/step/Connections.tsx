import { Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { CanvasNode } from '../../../canvas/graph';
import { exitLabel } from '../../../canvas/look';
import { lookOf } from '../../../lib/kinds';
import type { Drawing } from '../useDrawing';

/** Where each exit leads, without a pointer: the arrows can be drawn and removed here too (WCAG 2.5.7). */
export default function Connections({ node, drawing }: Readonly<{ node: CanvasNode; drawing: Drawing }>) {
  const { t } = useTranslation();
  const { exits, config } = node.data;
  const nameOf = (id: string) => {
    const target = drawing.nodes.find((one) => one.id === id);
    return target ? target.data.title || `${t(lookOf(target.data.kind).labelKey)} (${id})` : id;
  };
  if (!exits.length) return null;
  return (
    <Stack spacing={1}>
      <Typography variant="overline">{t('workflows.step.connections')}</Typography>
      {exits.map((exit) => {
        const arrows = drawing.edges.filter((edge) => edge.source === node.id && (edge.sourceHandle ?? 'next') === exit);
        const linked = new Set(arrows.map((edge) => edge.target));
        const free = drawing.nodes.filter((one) => one.id !== node.id && one.data.kind !== 'start' && one.data.kind !== 'note' && !linked.has(one.id));
        return (
          <Stack key={exit} spacing={0.75}>
            <TextField select size="small" label={exitLabel(exit, config, t)} value="" onChange={(event) => drawing.connect(node.id, exit, event.target.value)}>
              {free.length === 0 ? (
                <MenuItem value="" disabled>
                  {t('workflows.step.noTarget')}
                </MenuItem>
              ) : null}
              {free.map((one) => (
                <MenuItem key={one.id} value={one.id}>
                  {nameOf(one.id)}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction="row" useFlexGap spacing={0.75} sx={{ flexWrap: 'wrap' }}>
              {arrows.map((edge) => (
                <Chip key={edge.id} size="small" label={nameOf(edge.target)} onDelete={() => drawing.disconnect(edge.id)} />
              ))}
            </Stack>
          </Stack>
        );
      })}
    </Stack>
  );
}
