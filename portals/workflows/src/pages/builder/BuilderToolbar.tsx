import { Box, Chip, Stack, Tooltip, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SaveIcon from '@mui/icons-material/Save';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import { WORKFLOW_STATUS_COLORS, WORKFLOW_STATUS_KEYS } from '../../lib/labels';
import type { Issue, Workflow } from '../../lib/types';

interface Props {
  workflow: Workflow;
  issues: readonly Issue[];
  dirty: boolean;
  busy: boolean;
  onBack: () => void;
  onSave: () => void;
  onRun: () => void;
  onTidy: () => void;
  onAskAi: () => void;
  onSchedule: () => void;
  onStatus: () => void;
}

/** What is wrong with the drawing, as one chip. */
function Health({ issues }: Readonly<{ issues: readonly Issue[] }>) {
  const { t } = useTranslation();
  const errors = issues.filter((issue) => issue.level === 'ERROR');
  const rest = issues.length - errors.length;
  const label = errors.length ? t('workflows.builder.errors', { vars: { count: errors.length } }) : t('workflows.builder.warnings', { vars: { count: rest } });
  if (!issues.length) return <Chip size="small" color="success" variant="outlined" label={t('workflows.builder.ready')} />;
  return (
    <Tooltip title={issues.map((issue) => issue.message).join(' ')}>
      <Chip size="small" color={errors.length ? 'error' : 'warning'} variant="outlined" label={label} tabIndex={0} data-testid="workflow-health" />
    </Tooltip>
  );
}

export default function BuilderToolbar({ workflow, issues, dirty, busy, onBack, onSave, onRun, onTidy, onAskAi, onSchedule, onStatus }: Readonly<Props>) {
  const { t } = useTranslation();
  const active = workflow.status === 'ACTIVE';
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', px: 1.5, py: 1 }}>
      <DuncitIconButton aria-label={t('workflows.builder.back')} onClick={onBack}>
        <ArrowBackIcon />
      </DuncitIconButton>
      <Box sx={{ minWidth: 0, flex: { xs: '1 1 calc(100% - 48px)', sm: 1 } }}>
        <Typography variant="subtitle1" component="h1" noWrap title={workflow.name} sx={{ fontWeight: 700 }}>
          {workflow.name}
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusChip status={workflow.status} colorMap={WORKFLOW_STATUS_COLORS} label={t(WORKFLOW_STATUS_KEYS[workflow.status])} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('workflows.builder.version', { vars: { version: workflow.version } })}
          </Typography>
          <Health issues={issues} />
          {dirty ? <Chip size="small" color="warning" label={t('workflows.builder.unsaved')} /> : null}
        </Stack>
      </Box>
      <DuncitButton size="small" startIcon={<AutoFixHighIcon />} onClick={onTidy} disabled={busy || dirty}>
        {t('workflows.builder.tidy')}
      </DuncitButton>
      <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={onAskAi} disabled={busy || dirty}>
        {t('workflows.builder.askAi')}
      </DuncitButton>
      <DuncitButton size="small" startIcon={<ScheduleIcon />} onClick={onSchedule}>
        {t('workflows.builder.schedule')}
      </DuncitButton>
      <DuncitButton size="small" onClick={onStatus} disabled={busy || dirty} data-testid="workflow-status-toggle">
        {t(active ? 'workflows.list.pause' : 'workflows.list.activate')}
      </DuncitButton>
      <DuncitButton size="small" variant="outlined" startIcon={<SaveIcon />} onClick={onSave} disabled={busy || !dirty} data-testid="workflow-save">
        {t(busy ? 'workflows.common.saving' : 'workflows.builder.save')}
      </DuncitButton>
      <DuncitButton size="small" variant="contained" startIcon={<PlayArrowIcon />} onClick={onRun} disabled={busy || dirty} data-testid="workflow-run">
        {t('workflows.builder.run')}
      </DuncitButton>
    </Stack>
  );
}
