import { useCallback } from 'react';
import { Alert, Divider, Stack, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { CALL_WORKFLOW_NODE_TYPE_KEYS, type CallWorkflowNodeData } from '@duncit/forms/schemas';
import { CallWorkflowNodeForm, isNodeField } from '../../../forms/call-workflow-node';
import { CallWorkflowEdgeForm } from '../../../forms/call-workflow-edge';
import { conditionOf, edgeIssuesOf, issueFor, type WorkflowCanvasEdge, type WorkflowCanvasNode } from './graph-io';
import type { WorkflowGraph } from './useWorkflowGraph';
import NodeArrows, { nodeName } from './NodeArrows';

function NodePanel({ node, graph }: Readonly<{ node: WorkflowCanvasNode; graph: WorkflowGraph }>) {
  const { t } = useTranslation();
  const { updateNode, removeNode } = graph;
  const onChange = useCallback((settings: CallWorkflowNodeData) => updateNode(node.id, settings), [updateNode, node.id]);
  const wholeStep = node.data.issues.filter((issue) => !isNodeField(issue.field));
  return (
    <Stack spacing={1.5} data-testid="workflow-node-panel">
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t('crm.callWorkflow.panel.nodeTitle', { vars: { type: t(CALL_WORKFLOW_NODE_TYPE_KEYS[node.data.type]), id: node.id } })}
      </Typography>
      {wholeStep.map((issue) => (
        <Alert key={issue.message} severity="error">
          {issue.message}
        </Alert>
      ))}
      <CallWorkflowNodeForm key={node.id} type={node.data.type} settings={node.data.settings} issues={node.data.issues} onChange={onChange} />
      <Divider />
      <NodeArrows key={`arrows-${node.id}`} node={node} graph={graph} />
      <Divider />
      {node.data.type === 'start' ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('crm.callWorkflow.panel.startFixed')}
        </Typography>
      ) : (
        <DuncitButton color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => removeNode(node.id)}>
          {t('crm.callWorkflow.panel.deleteNode')}
        </DuncitButton>
      )}
    </Stack>
  );
}

function EdgePanel({ edge, graph }: Readonly<{ edge: WorkflowCanvasEdge; graph: WorkflowGraph }>) {
  const { t } = useTranslation();
  const { updateEdge, removeEdge, nodes } = graph;
  const onChange = useCallback((condition: string) => updateEdge(edge.id, condition), [updateEdge, edge.id]);
  const name = (id: string) => {
    const node = nodes.find((item) => item.id === id);
    return node ? nodeName(node, t) : id;
  };
  const issues = edgeIssuesOf(edge);
  const wholeArrow = issues.filter((issue) => issue.field !== 'condition');
  return (
    <Stack spacing={1.5} data-testid="workflow-edge-panel">
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t('crm.callWorkflow.panel.edgeTitle', { vars: { from: name(edge.source), to: name(edge.target) } })}
      </Typography>
      {wholeArrow.map((issue) => (
        <Alert key={issue.message} severity="error">
          {issue.message}
        </Alert>
      ))}
      <CallWorkflowEdgeForm key={edge.id} condition={conditionOf(edge)} issue={issueFor(issues, 'condition')} onChange={onChange} />
      <DuncitButton color="error" variant="outlined" startIcon={<DeleteOutlineIcon />} onClick={() => removeEdge(edge.id)}>
        {t('crm.callWorkflow.panel.deleteEdge')}
      </DuncitButton>
    </Stack>
  );
}

/** What is selected on the canvas, to edit: a step's settings and arrows, or an arrow's condition. */
export default function SidePanel({ graph }: Readonly<{ graph: WorkflowGraph }>) {
  const { t } = useTranslation();
  if (graph.selectedNode) return <NodePanel node={graph.selectedNode} graph={graph} />;
  if (graph.selectedEdge) return <EdgePanel edge={graph.selectedEdge} graph={graph} />;
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {t('crm.callWorkflow.panel.empty')}
    </Typography>
  );
}
