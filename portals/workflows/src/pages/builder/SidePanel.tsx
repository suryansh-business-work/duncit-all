import { useMemo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import type { NodeCatalog, NodeKind, Workflow } from '../../lib/types';
import DetailsForm from './details-form';
import InsightsPanel from './InsightsPanel';
import InputsPanel from './InputsPanel';
import StepPanel from './step/StepPanel';
import type { Drawing } from './useDrawing';
import VersionsPanel from './VersionsPanel';

interface Props {
  workflow: Workflow;
  drawing: Drawing;
  catalog: NodeCatalog;
  kinds: ReadonlyMap<string, NodeKind>;
  /** The drawing itself was replaced. */
  onWorkflow: (workflow: Workflow) => void;
  /** Something beside the drawing was saved. */
  onNoted: (workflow: Workflow) => void;
}

const PREFIX = 'workflow-panel';
type Panel = 'step' | 'workflow' | 'inputs' | 'insights' | 'versions';

/** The right column: the selected step, or the workflow as a whole. */
export default function SidePanel({ workflow, drawing, catalog, kinds, onWorkflow, onNoted }: Readonly<Props>) {
  const { t } = useTranslation();
  const items = useMemo(
    () => [
      { value: 'step' as const, label: t('workflows.builder.panelStep') },
      { value: 'workflow' as const, label: t('workflows.builder.panelWorkflow') },
      { value: 'inputs' as const, label: t('workflows.builder.panelInputs') },
      { value: 'insights' as const, label: t('workflows.builder.panelInsights') },
      { value: 'versions' as const, label: t('workflows.builder.panelVersions') },
    ],
    [t]
  );
  const tabs = useTabParam<Panel>({ items, fallback: 'step' });
  const panel = tabs.value;
  return (
    <Box>
      <DuncitTabs {...tabs} idPrefix={PREFIX} variant="scrollable" scrollButtons="auto" searchable={false} sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />
      <Box {...tabPanelProps(PREFIX, panel)} sx={{ p: 2 }}>
        {panel === 'step' && drawing.selected ? <StepPanel key={drawing.selected.id} workflow={workflow} node={drawing.selected} drawing={drawing} catalog={catalog} meta={kinds.get(drawing.selected.data.kind)} onWorkflow={onNoted} /> : null}
        {panel === 'step' && !drawing.selected ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('workflows.builder.noSelection')}
          </Typography>
        ) : null}
        {panel === 'workflow' ? <DetailsForm workflow={workflow} onSaved={onNoted} /> : null}
        {panel === 'inputs' ? <InputsPanel inputs={drawing.inputs} onChange={drawing.changeInputs} /> : null}
        {panel === 'insights' ? <InsightsPanel workflowId={workflow.id} /> : null}
        {panel === 'versions' ? <VersionsPanel workflow={workflow} onWorkflow={onWorkflow} /> : null}
      </Box>
    </Box>
  );
}
