import { Box, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { useTranslation } from '@duncit/shell';
import { textOn, tokens } from '@duncit/theme';
import { lookOf } from '../lib/kinds';
import type { StepData } from './graph';
import { InHandle, OutHandles } from './Handles';
import LiveBadge from './LiveBadge';
import { borderColor, stepColor } from './look';

const SIDE = 74;

/** A choice: a diamond, its question under it and its exits beside it. */
export default function DiamondNode({ data, selected }: Readonly<{ data: StepData; selected: boolean }>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const look = lookOf(data.kind);
  const Icon = look.icon;
  const color = stepColor(theme, data.kind);
  const issues = data.issues.map((issue) => issue.message).join(' ');
  const times = data.live ? data.live.times : (data.stats?.executions ?? 0);
  const dim = data.live?.status === 'NOT_RUN' || data.live?.status === 'SKIPPED';
  return (
    <Stack data-testid={`workflow-node-${data.kind}`} sx={{ width: 200, alignItems: 'center', position: 'relative', opacity: dim ? 0.55 : 1 }}>
      <InHandle />
      <Box sx={{ width: SIDE, height: SIDE, my: 2, transform: 'rotate(45deg)', borderRadius: 1.5, bgcolor: color, border: '3px solid', borderColor: borderColor(theme, data, selected), boxShadow: selected ? 6 : 2, display: 'grid', placeItems: 'center' }}>
        <Icon aria-hidden sx={{ transform: 'rotate(-45deg)', color: textOn(color, tokens.neutral[900]) }} />
      </Box>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', px: 1, py: 0.5, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', maxWidth: '100%' }}>
        <Typography variant="caption" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
          {data.title || t(look.labelKey)}
        </Typography>
        {data.live ? <LiveBadge live={data.live} /> : null}
        {!data.live && issues ? (
          <Tooltip title={issues}>
            <ErrorOutlinedIcon color="error" fontSize="small" role="img" aria-label={issues} />
          </Tooltip>
        ) : null}
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {times > 0 ? t('workflows.builder.executions', { vars: { count: times } }) : t('workflows.builder.notRunYet')}
      </Typography>
      <Box sx={{ alignSelf: 'stretch' }}>
        <OutHandles data={data} />
      </Box>
    </Stack>
  );
}
