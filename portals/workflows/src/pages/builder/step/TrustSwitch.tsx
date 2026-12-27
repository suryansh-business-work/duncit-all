import { FormControlLabel, FormHelperText, Stack, Switch } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import type { CanvasNode } from '../../../canvas/graph';
import { TOOL, TRUST_STEP } from '../../../graphql/operations';
import type { Tool, Workflow } from '../../../lib/types';
import { useAction } from '../../../lib/useAction';

interface Props {
  workflow: Workflow;
  node: CanvasNode;
  /** Trust is for a saved step: an unsaved change could be something else. */
  dirty: boolean;
  onWorkflow: (workflow: Workflow) => void;
}

/** A person's word that this step may change data without asking each time. */
export default function TrustSwitch({ workflow, node, dirty, onWorkflow }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { act, busy } = useAction();
  const { kind, config } = node.data;
  const saved = workflow.nodes.find((one) => one.id === node.id)?.tool ?? '';
  const name = kind === 'http_request' ? '' : saved;
  const { data } = useQuery<{ workflowTool: Tool }>(TOOL, { variables: { name }, skip: !name });
  const sends = kind === 'http_request' && config.method !== 'GET';
  const changes = data ? data.workflowTool.risk !== 'READ' && !data.workflowTool.always_asks : false;
  if (!sends && !changes) return null;
  const trusted = workflow.trusted_steps.find((step) => step.node_id === node.id);
  const toggle = async () => {
    const sure = trusted || (await confirm({ title: t('workflows.step.trustConfirm'), message: t('workflows.step.trustMessage'), confirmLabel: t('workflows.step.trustYes'), destructive: true }));
    if (!sure) return;
    const answer = await act<{ trustWorkflowStep: Workflow }>(TRUST_STEP, { workflow_id: workflow.id, node_id: node.id, trusted: !trusted });
    if (answer) onWorkflow(answer.trustWorkflowStep);
  };
  return (
    <Stack>
      <FormControlLabel
        control={<Switch checked={Boolean(trusted)} onChange={toggle} disabled={busy || dirty} slotProps={{ input: { 'aria-describedby': 'workflow-trust-hint' } }} />}
        label={t('workflows.step.trust')}
      />
      <FormHelperText id="workflow-trust-hint">
        {trusted ? t('workflows.step.trustedBy', { vars: { name: trusted.by_name } }) : t(dirty ? 'workflows.builder.saveFirst' : 'workflows.step.trustHint')}
      </FormHelperText>
    </Stack>
  );
}
