import type { DragEvent } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_NODE_HINT_KEYS, CALL_WORKFLOW_NODE_TYPES, CALL_WORKFLOW_NODE_TYPE_KEYS, type CallWorkflowNodeType } from '@duncit/forms/schemas';
import { NODE_ICONS } from './nodeIcons';

/** The palette drags a step type under this MIME type. */
export const DRAG_TYPE = 'application/x-duncit-call-workflow-node';

interface Props {
  onAdd: (type: CallWorkflowNodeType) => void;
}

/**
 * The steps a workflow may add. Each is a button — pressing it adds the step
 * under the lowest one and selects it — and is also draggable onto the canvas
 * for anyone placing it by hand, so no pointer is ever required (WCAG 2.5.7).
 * The start step is fixed: every workflow already has its one start.
 */
export default function NodePalette({ onAdd }: Readonly<Props>) {
  const { t } = useTranslation();
  const startDrag = (type: CallWorkflowNodeType) => (event: DragEvent) => {
    event.dataTransfer.setData(DRAG_TYPE, type);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <Stack spacing={1} sx={{ p: 1.5 }} data-testid="workflow-palette">
      <Box>
        <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>
          {t('crm.callWorkflow.palette')}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crm.callWorkflow.paletteHint')}
        </Typography>
      </Box>
      {CALL_WORKFLOW_NODE_TYPES.filter((type) => type !== 'start').map((type) => {
        const Icon = NODE_ICONS[type];
        const label = t(CALL_WORKFLOW_NODE_TYPE_KEYS[type]);
        return (
          <ButtonBase
            key={type}
            draggable
            onDragStart={startDrag(type)}
            onClick={() => onAdd(type)}
            aria-label={t('crm.callWorkflow.addNode', { vars: { name: label } })}
            sx={{
              justifyContent: 'flex-start',
              textAlign: 'left',
              gap: 1.25,
              px: 1.25,
              py: 1,
              borderRadius: 2,
              border: 1,
              borderColor: 'divider',
              bgcolor: 'background.paper',
              cursor: 'grab',
              minHeight: 44,
              '&:hover': { bgcolor: 'action.hover' },
              '&.Mui-focusVisible': { borderColor: 'primary.main', bgcolor: 'action.focus' },
            }}
            focusRipple
          >
            <Box sx={{ color: 'primary.main', display: 'flex' }}>
              <Icon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {label}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.3 }}>
                {t(CALL_WORKFLOW_NODE_HINT_KEYS[type])}
              </Typography>
            </Box>
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
