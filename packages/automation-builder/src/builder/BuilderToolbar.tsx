import type { ReactNode } from 'react';
import { Chip, Stack, TextField, Tooltip } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SaveIcon from '@mui/icons-material/Save';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import ChatIcon from '@mui/icons-material/Chat';
import HistoryIcon from '@mui/icons-material/History';
import SendIcon from '@mui/icons-material/Send';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { StatusChip } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { FLOW_STATUS_KEYS } from '../labels';
import type { FlowStatus } from '../types';

export type SidePanelKind = 'inspector' | 'test' | 'runs' | 'bot';

interface Props {
  name: string;
  status: FlowStatus;
  issueCount: number;
  dirty: boolean;
  saving: boolean;
  changingStatus: boolean;
  panel: SidePanelKind;
  /** WhatsApp bots only: offer the bot settings panel (numbers, test mode, takeover). */
  showBotSettings: boolean;
  onNameChange: (name: string) => void;
  onBack: () => void;
  onSave: () => void;
  onToggleActive: () => void;
  onRunNow: () => void;
  onPanel: (panel: SidePanelKind) => void;
}

const STATUS_COLORS = { DRAFT: 'default', ACTIVE: 'success', PAUSED: 'warning' } as const;

interface ToggleProps {
  kind: SidePanelKind;
  panel: SidePanelKind;
  icon: ReactNode;
  label: string;
  onPanel: (panel: SidePanelKind) => void;
}

/** A button that opens one side panel, and closes it back to the inspector when pressed again. */
function PanelToggle({ kind, panel, icon, label, onPanel }: Readonly<ToggleProps>) {
  const open = panel === kind;
  return (
    <DuncitButton
      variant={open ? 'contained' : 'outlined'}
      size="small"
      startIcon={icon}
      onClick={() => onPanel(open ? 'inspector' : kind)}
      aria-pressed={open}
      data-testid={`automation-${kind}-toggle`}
    >
      {label}
    </DuncitButton>
  );
}

/** The strip above the canvas: the flow's name and state, and everything one does to a flow as a whole. */
export default function BuilderToolbar({
  name,
  status,
  issueCount,
  dirty,
  saving,
  changingStatus,
  panel,
  showBotSettings,
  onNameChange,
  onBack,
  onSave,
  onToggleActive,
  onRunNow,
  onPanel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const active = status === 'ACTIVE';
  const issueLabel = issueCount ? t('ai.automation.builder.issues', { vars: { count: issueCount } }) : t('ai.automation.builder.noIssues');

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, px: 1.5, py: 1 }} data-testid="automation-toolbar">
      <Tooltip title={t('ai.automation.builder.back')}>
        <span>
          <DuncitIconButton aria-label={t('ai.automation.builder.back')} onClick={onBack} data-testid="automation-back">
            <ArrowBackIcon />
          </DuncitIconButton>
        </span>
      </Tooltip>
      <TextField
        size="small"
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        label={t('ai.automation.builder.nameLabel')}
        error={!name.trim()}
        helperText={name.trim() ? undefined : t('ai.automation.builder.nameRequired')}
        sx={{ minWidth: 240 }}
        slotProps={{ htmlInput: { 'data-testid': 'automation-flow-name-field', maxLength: 80 } }}
      />
      <StatusChip size="small" status={status} colorMap={STATUS_COLORS} label={t(FLOW_STATUS_KEYS[status])} />
      <Tooltip title={t('ai.automation.builder.issuesTitle')}>
        <Chip size="small" variant="outlined" color={issueCount ? 'error' : 'success'} label={issueLabel} data-testid="automation-issues" />
      </Tooltip>
      {dirty && <Chip size="small" color="warning" variant="outlined" label={t('ai.automation.builder.unsaved')} />}

      <Stack direction="row" spacing={1} sx={{ ml: 'auto', flexWrap: 'wrap', rowGap: 1 }}>
        {showBotSettings && (
          <PanelToggle kind="bot" panel={panel} icon={<SmartToyOutlinedIcon />} label={t('ai.automation.builder.botSettings')} onPanel={onPanel} />
        )}
        <PanelToggle kind="runs" panel={panel} icon={<HistoryIcon />} label={t('ai.automation.builder.runs')} onPanel={onPanel} />
        <DuncitButton variant="outlined" size="small" startIcon={<SendIcon />} onClick={onRunNow} disabled={dirty} data-testid="automation-run-now">
          {t('ai.automation.builder.runNow')}
        </DuncitButton>
        <PanelToggle kind="test" panel={panel} icon={<ChatIcon />} label={t('ai.automation.builder.test')} onPanel={onPanel} />
        <DuncitButton
          variant="outlined"
          size="small"
          color={active ? 'warning' : 'primary'}
          startIcon={active ? <PauseIcon /> : <PlayArrowIcon />}
          onClick={onToggleActive}
          disabled={changingStatus || dirty}
          data-testid="automation-toggle-active"
        >
          {active ? t('ai.automation.builder.pause') : t('ai.automation.builder.activate')}
        </DuncitButton>
        <DuncitButton variant="contained" size="small" startIcon={<SaveIcon />} onClick={onSave} disabled={saving || !name.trim()} data-testid="automation-save">
          {saving ? t('ai.automation.builder.saving') : t('ai.automation.builder.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
