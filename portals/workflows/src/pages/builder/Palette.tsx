import { useMemo, useState, type DragEvent } from 'react';
import { Box, ButtonBase, Chip, Divider, Stack, TextField, Typography, useTheme } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DRAG_KIND } from '../../canvas/FlowCanvas';
import IconTile from '../../canvas/IconTile';
import { cardFill, edgeColor, stepColor } from '../../canvas/look';
import { GROUP_ORDER, lookOf } from '../../lib/kinds';
import { GROUP_KEYS } from '../../lib/labels';
import type { NodeKind } from '../../lib/types';

interface Props {
  kinds: readonly NodeKind[];
  onAdd: (kind: string) => void;
}

function Legend() {
  const theme = useTheme();
  const { t } = useTranslation();
  const rows = [
    { key: 'next', label: t('workflows.builder.legendNext'), color: edgeColor(theme, 'next'), dashed: false },
    { key: 'branch', label: t('workflows.builder.legendBranch'), color: edgeColor(theme, 'yes'), dashed: false },
    { key: 'error', label: t('workflows.builder.legendError'), color: edgeColor(theme, 'error'), dashed: true },
    { key: 'active', label: t('workflows.builder.legendActive'), color: theme.palette.success.main, dashed: false },
  ];
  return (
    <Stack spacing={0.75}>
      <Typography variant="overline">{t('workflows.builder.connection')}</Typography>
      {rows.map((row) => (
        <Stack key={row.key} direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 1, py: 0.5, borderRadius: 1, bgcolor: 'action.hover' }}>
          <Box aria-hidden sx={{ width: 40, borderTop: '2px', borderTopStyle: row.dashed ? 'dashed' : 'solid', borderColor: row.color }} />
          <Typography variant="caption">{row.label}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/** Every kind of step by group. Press to add, or drag onto the canvas. */
export default function Palette({ kinds, onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const groups = useMemo(
    () =>
      GROUP_ORDER.map((group) => ({
        group,
        rows: kinds.filter((kind) => kind.group === group && kind.kind !== 'start' && `${t(lookOf(kind.kind).labelKey)} ${t(lookOf(kind.kind).hintKey)}`.toLowerCase().includes(words)),
      })).filter(({ rows }) => rows.length > 0),
    [kinds, words, t]
  );
  const drag = (kind: string) => (event: DragEvent) => {
    event.dataTransfer.setData(DRAG_KIND, kind);
    event.dataTransfer.effectAllowed = 'move';
  };
  return (
    <Stack spacing={1.25} sx={{ p: 1.5 }} data-testid="workflow-palette">
      <Box>
        <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t('workflows.builder.palette')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('workflows.builder.paletteHint')}
        </Typography>
      </Box>
      <TextField size="small" label={t('workflows.builder.paletteSearch')} value={search} onChange={(event) => setSearch(event.target.value)} />
      {groups.length === 0 ? <Typography variant="body2">{t('workflows.builder.paletteEmpty')}</Typography> : null}
      {groups.map(({ group, rows }) => (
        <Stack key={group} spacing={1}>
          <Typography variant="overline" sx={{ lineHeight: 1.4 }}>
            {t(GROUP_KEYS[group])}
          </Typography>
          {rows.map(({ kind }) => {
            const look = lookOf(kind);
            const color = stepColor(theme, kind);
            const label = t(look.labelKey);
            return (
              <ButtonBase
                key={kind}
                draggable
                onDragStart={drag(kind)}
                onClick={() => onAdd(kind)}
                aria-label={t('workflows.builder.addStep', { vars: { name: label } })}
                data-testid={`workflow-palette-${kind}`}
                sx={{ justifyContent: 'flex-start', textAlign: 'left', gap: 1.25, p: 1.25, borderRadius: 2, border: '2px solid', borderColor: color, background: cardFill(theme, color), cursor: 'grab' }}
              >
                <IconTile icon={look.icon} color={color} />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {label}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.3 }}>
                    {t(look.hintKey)}
                  </Typography>
                </Box>
                <Box sx={{ flex: 1 }} />
                {group === 'AI' ? <Chip size="small" label={t('workflows.group.ai')} variant="outlined" sx={{ borderColor: color }} /> : null}
              </ButtonBase>
            );
          })}
        </Stack>
      ))}
      <Divider />
      <Legend />
    </Stack>
  );
}
