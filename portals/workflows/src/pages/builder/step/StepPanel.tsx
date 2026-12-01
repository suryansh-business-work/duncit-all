import { useState } from 'react';
import { Alert, Divider, Stack, TextField, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import type { CanvasNode } from '../../../canvas/graph';
import { lookOf } from '../../../lib/kinds';
import type { NodeCatalog, NodeKind, Workflow } from '../../../lib/types';
import type { Drawing } from '../useDrawing';
import Connections from './Connections';
import StepFields from './StepFields';
import StepFigures from './StepFigures';
import TrustSwitch from './TrustSwitch';

interface Props {
  workflow: Workflow;
  node: CanvasNode;
  drawing: Drawing;
  catalog: NodeCatalog;
  meta: NodeKind | undefined;
  onWorkflow: (workflow: Workflow) => void;
}

const PREFIX = 'workflow-step';

/** The selected step: its settings, where it leads, and how often it ran with what it was given and answered. */
export default function StepPanel({ workflow, node, drawing, catalog, meta, onWorkflow }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = node;
  const [title, setTitle] = useState(data.title);
  const [notes, setNotes] = useState(data.notes);
  const tabs = useTabParam<'settings' | 'figures'>({
    items: [
      { value: 'settings', label: t('workflows.step.settings') },
      { value: 'figures', label: t('workflows.step.figures') },
    ],
    fallback: 'settings',
    param: 'selectedtab_step',
  });
  const rename = (value: string) => {
    setTitle(value);
    drawing.changeNode(node.id, { title: value });
  };
  const annotate = (value: string) => {
    setNotes(value);
    drawing.changeNode(node.id, { notes: value });
  };
  return (
    <Stack spacing={2} data-testid="workflow-step-panel">
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {t(lookOf(data.kind).labelKey)}
      </Typography>
      <TextField
        size="small"
        label={t('workflows.step.name')}
        value={title}
        onChange={(event) => rename(event.target.value)}
        helperText={t('workflows.step.idHint', { vars: { reference: `{{steps.${node.id}}}` } })}
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      {data.issues.map((issue) => (
        <Alert key={issue.message} severity={issue.level === 'ERROR' ? 'error' : 'warning'}>
          {issue.message}
        </Alert>
      ))}
      <DuncitTabs {...tabs} idPrefix={PREFIX} searchable={false} />
      <div {...tabPanelProps(PREFIX, tabs.value)}>
        {tabs.value === 'settings' ? (
          <Stack spacing={2}>
            {meta ? <StepFields key={node.id} node={node} meta={meta} catalog={catalog} workflow={workflow} onChange={(config) => drawing.changeNode(node.id, { config })} /> : null}
            <TrustSwitch workflow={workflow} node={node} dirty={drawing.dirty} onWorkflow={onWorkflow} />
            <Divider />
            <Connections node={node} drawing={drawing} />
            <TextField size="small" multiline minRows={2} label={t('workflows.field.notes')} value={notes} onChange={(event) => annotate(event.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
            {data.kind === 'start' ? null : (
              <Stack direction="row" spacing={1}>
                <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={() => drawing.duplicateNode(node.id)}>
                  {t('workflows.builder.duplicateStep')}
                </DuncitButton>
                <DuncitButton size="small" color="error" startIcon={<DeleteOutlinedIcon />} onClick={() => drawing.removeNode(node.id)}>
                  {t('workflows.builder.deleteStep')}
                </DuncitButton>
              </Stack>
            )}
          </Stack>
        ) : (
          <StepFigures workflowId={workflow.id} nodeId={node.id} stats={data.stats} />
        )}
      </div>
    </Stack>
  );
}
