import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Box, Paper, Stack, Typography, useTheme } from '@mui/material';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_ACTION_KEYS, CALL_WORKFLOW_DATA_SOURCE_KEYS, CALL_WORKFLOW_NODE_TYPE_KEYS, type CallWorkflowNodeData } from '@duncit/forms/schemas';
import type { Translate } from '@duncit/forms/schemas';
import type { WorkflowCanvasNode } from './graph-io';
import { NODE_ICONS } from './nodeIcons';

export const NODE_WIDTH = 240;

/** The one line a step card shows: its label, else its text, else what it reads or runs. */
export function nodeSummary(settings: CallWorkflowNodeData, t: Translate): string {
  if (settings.label) return settings.label;
  if (settings.text) return settings.text;
  if (settings.source) return t(CALL_WORKFLOW_DATA_SOURCE_KEYS[settings.source]);
  if (settings.action) return t(CALL_WORKFLOW_ACTION_KEYS[settings.action]);
  return '';
}

/**
 * One step on the canvas. Module-scope and memoised: React Flow remounts every
 * node when a node type's component changes identity. A step with problems
 * gets a red border and the problems as text (not colour alone, WCAG 1.4.1).
 */
function WorkflowNode({ id, data, selected }: NodeProps<WorkflowCanvasNode>) {
  const theme = useTheme();
  const { t } = useTranslation();
  const Icon = NODE_ICONS[data.type];
  const hasIssues = data.issues.length > 0;
  const summary = nodeSummary(data.settings, t);

  let borderColor = theme.palette.divider;
  if (hasIssues) borderColor = theme.palette.error.main;
  if (selected) borderColor = theme.palette.primary.main;

  return (
    <Paper
      elevation={selected ? 6 : 1}
      data-testid={`workflow-node-${id}`}
      sx={{ width: NODE_WIDTH, borderRadius: 2, border: 2, borderColor, bgcolor: 'background.paper', px: 1.5, py: 1 }}
    >
      {data.type !== 'start' && <Handle type="target" position={Position.Top} aria-label={t('crm.callWorkflow.panel.connectTo')} />}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ color: 'primary.main', display: 'flex', mt: 0.25 }}>
          <Icon fontSize="small" />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t(CALL_WORKFLOW_NODE_TYPE_KEYS[data.type])}
          </Typography>
          {summary && (
            <Typography variant="caption" noWrap title={summary} sx={{ color: 'text.secondary', display: 'block' }}>
              {summary}
            </Typography>
          )}
        </Box>
      </Stack>
      {hasIssues && (
        <Stack direction="row" spacing={0.5} sx={{ mt: 0.75, color: 'error.main', alignItems: 'flex-start' }} role="alert">
          <ErrorOutlinedIcon fontSize="inherit" sx={{ mt: 0.25 }} />
          <Typography variant="caption">{data.issues.map((issue) => issue.message).join(' · ')}</Typography>
        </Stack>
      )}
      {data.type !== 'end' && <Handle type="source" position={Position.Bottom} />}
    </Paper>
  );
}

export default memo(WorkflowNode);
