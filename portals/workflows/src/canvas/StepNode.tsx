import { memo } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Box, Chip, Divider, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import { useTranslation } from '@duncit/shell';
import { formatDuration } from '../lib/format';
import { isDiamond, lookOf } from '../lib/kinds';
import { GROUP_KEYS } from '../lib/labels';
import DiamondNode from './DiamondNode';
import type { CanvasNode, StepData } from './graph';
import { InHandle, OutHandles } from './Handles';
import IconTile from './IconTile';
import LiveBadge from './LiveBadge';
import { borderColor, cardFill, liveColor, stepColor } from './look';
import { summaryLines } from './summary';

export const CARD_WIDTH = 268;

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 currentColor; }
  50% { box-shadow: 0 0 0 5px transparent; }
`;

/** A card's foot: how long it takes and how often it ran, or what it did in the run that is shown. */
function Foot({ data, color }: Readonly<{ data: StepData; color: string }>) {
  const { t } = useTranslation();
  const { live, stats } = data;
  const ms = live ? live.ms : stats?.average_ms;
  const times = live ? live.times : (stats?.executions ?? 0);
  const ran = times > 0;
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 0.75 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {ran ? formatDuration(ms, t) : t('workflows.builder.notRunYet')}
      </Typography>
      {ran ? (
        <Tooltip title={t('workflows.builder.executions', { vars: { count: times } })}>
          <Chip size="small" label={times} variant="outlined" sx={{ borderColor: color, height: 20 }} />
        </Tooltip>
      ) : null}
    </Stack>
  );
}

function Issues({ data }: Readonly<{ data: StepData }>) {
  if (!data.issues.length) return null;
  const text = data.issues.map((issue) => issue.message).join(' ');
  const hard = data.issues.some((issue) => issue.level === 'ERROR');
  return (
    <Tooltip title={text}>
      <ErrorOutlinedIcon color={hard ? 'error' : 'warning'} fontSize="small" aria-label={text} role="img" />
    </Tooltip>
  );
}

function CardNode({ data, selected }: Readonly<{ data: StepData; selected: boolean }>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const look = lookOf(data.kind);
  const color = stepColor(theme, data.kind);
  const live = liveColor(theme, data.live);
  const lines = summaryLines(data);
  const dim = data.live?.status === 'NOT_RUN' || data.live?.status === 'SKIPPED';
  return (
    <Box
      data-testid={`workflow-node-${data.kind}`}
      sx={{
        width: CARD_WIDTH,
        p: 1.75,
        borderRadius: 2,
        border: '2px solid',
        borderColor: borderColor(theme, data, selected),
        background: cardFill(theme, color),
        boxShadow: selected ? 6 : 2,
        opacity: dim ? 0.55 : 1,
        color: live ?? 'inherit',
        transition: 'opacity 200ms ease, border-color 200ms ease',
        '@media (prefers-reduced-motion: no-preference)': data.live?.status === 'RUNNING' ? { animation: `${pulse} 1.4s ease-in-out infinite` } : {},
      }}
    >
      {data.kind === 'start' || data.kind === 'note' ? null : <InHandle />}
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start', color: 'text.primary' }}>
        <IconTile icon={look.icon} color={color} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Chip size="small" label={t(GROUP_KEYS[look.group])} variant="outlined" sx={{ height: 20, borderColor: color, mb: 0.25 }} />
          <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.3, wordBreak: 'break-word' }}>
            {data.title || t(look.labelKey)}
          </Typography>
        </Box>
        {data.live ? <LiveBadge live={data.live} /> : <Issues data={data} />}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.75 }}>
        {data.title ? t(look.labelKey) : t(look.hintKey)}
      </Typography>
      {lines.map((line, index) => (
        <Stack key={`${index}-${line}`} direction="row" spacing={0.75} sx={{ alignItems: 'center', mt: 0.25, color: 'text.primary' }}>
          <FiberManualRecordIcon sx={{ fontSize: 8, color }} aria-hidden />
          <Typography variant="caption" noWrap title={line}>
            {line}
          </Typography>
        </Stack>
      ))}
      {data.kind === 'note' ? null : (
        <Box sx={{ color: 'text.primary' }}>
          <Divider sx={{ mt: 1, borderColor: color, opacity: 0.4 }} />
          <Foot data={data} color={color} />
          <OutHandles data={data} />
        </Box>
      )}
    </Box>
  );
}

/**
 * One step on the canvas. Module-scope and memoised: React Flow remounts every
 * node when this component's identity changes.
 */
function StepNode({ data, selected }: NodeProps<CanvasNode>) {
  return isDiamond(data.kind) ? <DiamondNode data={data} selected={selected} /> : <CardNode data={data} selected={selected} />;
}

export default memo(StepNode);
