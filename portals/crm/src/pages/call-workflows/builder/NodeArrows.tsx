import { useState } from 'react';
import { IconButton, List, ListItem, ListItemButton, ListItemText, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import AddLinkIcon from '@mui/icons-material/AddLink';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_NODE_TYPE_KEYS, type Translate } from '@duncit/forms/schemas';
import { conditionOf, type WorkflowCanvasNode } from './graph-io';
import type { WorkflowGraph } from './useWorkflowGraph';

/** How a step is named in lists: its label, else its type and id. */
export const nodeName = (node: WorkflowCanvasNode, t: Translate) =>
  node.data.settings.label || `${t(CALL_WORKFLOW_NODE_TYPE_KEYS[node.data.type])} (${node.id})`;

interface Props {
  node: WorkflowCanvasNode;
  graph: WorkflowGraph;
}

/**
 * The arrows leaving a step, each opened or removed from here, and a picker to
 * draw a new one — the keyboard's way to connect steps, which the canvas only
 * offers by dragging (WCAG 2.1.1, 2.5.7).
 */
export default function NodeArrows({ node, graph }: Readonly<Props>) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  if (node.data.type === 'end') return null;

  const byId = new Map(graph.nodes.map((item) => [item.id, item]));
  const out = graph.edges.filter((edge) => edge.source === node.id);
  const linked = new Set(out.map((edge) => edge.target));
  const choices = graph.nodes.filter((item) => item.id !== node.id && item.data.type !== 'start' && !linked.has(item.id));

  const add = () => {
    graph.connect(node.id, target);
    setTarget('');
  };

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h3">
        {t('crm.callWorkflow.panel.arrowsOut')}
      </Typography>
      {out.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crm.callWorkflow.panel.noArrows')}
        </Typography>
      ) : (
        <List dense disablePadding>
          {out.map((edge) => {
            const to = byId.get(edge.target);
            const name = to ? nodeName(to, t) : edge.target;
            return (
              <ListItem
                key={edge.id}
                disablePadding
                secondaryAction={
                  <Tooltip title={t('crm.callWorkflow.panel.deleteEdge')}>
                    <IconButton edge="end" size="small" aria-label={`${t('crm.callWorkflow.panel.deleteEdge')} · ${name}`} onClick={() => graph.removeEdge(edge.id)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                }
              >
                <ListItemButton
                  aria-label={t('crm.callWorkflow.panel.editArrow', { vars: { name } })}
                  onClick={() => graph.select({ kind: 'edge', id: edge.id })}
                >
                  <ListItemText primary={name} secondary={conditionOf(edge) || undefined} />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      )}
      {choices.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <TextField select size="small" fullWidth label={t('crm.callWorkflow.panel.connectTo')} value={target} onChange={(event) => setTarget(event.target.value)}>
            {choices.map((item) => (
              <MenuItem key={item.id} value={item.id}>
                {nodeName(item, t)}
              </MenuItem>
            ))}
          </TextField>
          <DuncitButton variant="outlined" startIcon={<AddLinkIcon />} disabled={!target} onClick={add} sx={{ flexShrink: 0 }}>
            {t('crm.callWorkflow.panel.connect')}
          </DuncitButton>
        </Stack>
      )}
    </Stack>
  );
}
