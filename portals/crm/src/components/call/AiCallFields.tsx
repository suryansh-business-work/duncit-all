import { Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import BoltIcon from '@mui/icons-material/Bolt';
import { ModelSelect, useTranslation } from '@duncit/shell';
import type { CrmCallProvider } from '@duncit/utils';
import type { CallSetup, CrmCallPrompt } from '../../api/call.gql';
import CallProviderPicker from '../call-window/CallProviderPicker';
import AiVoiceSelect from './AiVoiceSelect';
import StaticContentQuickAdd from './StaticContentQuickAdd';
import AiCallWorkflowsInfo from './AiCallWorkflowsInfo';

export interface AiCallChoice {
  promptId: string;
  /** The carrier the call goes through; null = the server's default. */
  provider: CrmCallProvider | null;
  voice: string;
  /** '' = the AI portal's default model. */
  aiModel: string;
}

interface Props {
  prompts: CrmCallPrompt[];
  loadingPrompts: boolean;
  setup: CallSetup | undefined;
  /** Whether the chosen carrier talks in real time. */
  realtime: boolean;
  value: AiCallChoice;
  onChange: (next: AiCallChoice) => void;
}

/**
 * What an AI call is set up with before it is placed: prompt, carrier, voice and
 * model. With no active prompt, one can be added in place and is picked once
 * saved; the active Dynamic Content workflows are listed for reference.
 */
export default function AiCallFields({ prompts, loadingPrompts, setup, realtime, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const set = (patch: Partial<AiCallChoice>) => onChange({ ...value, ...patch });

  return (
    <>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('crm.aiCall.intro')}
      </Typography>
      <TextField
        select
        size="small"
        label={t('crm.components.staticContentPrompt')}
        value={value.promptId}
        onChange={(e) => set({ promptId: e.target.value })}
        disabled={loadingPrompts}
        helperText={!loadingPrompts && prompts.length === 0 ? t('crm.aiCall.noPrompts') : ' '}
        fullWidth
      >
        {prompts.map((p) => (
          <MenuItem key={p.id} value={p.id}>
            {p.name}
            {p.language && p.language !== 'auto' ? ` · ${p.language}` : ''}
          </MenuItem>
        ))}
      </TextField>
      {!loadingPrompts && prompts.length === 0 && (
        <StaticContentQuickAdd
          onCreated={(prompt) => {
            if (prompt?.is_active) set({ promptId: prompt.id });
          }}
        />
      )}
      {/* Each carrier has its own voices, so a new carrier starts on the default one. */}
      <CallProviderPicker setup={setup} value={value.provider} onChange={(provider) => set({ provider, voice: '' })} />
      {value.provider && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="ai-call-engine">
          {realtime && <Chip size="small" color="primary" icon={<BoltIcon />} label={t('crm.aiCall.realtimeBadge')} />}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {realtime ? t('crm.aiCall.realtimeHint') : t('crm.aiCall.turnBasedHint')}
          </Typography>
        </Stack>
      )}
      <AiVoiceSelect realtime={realtime} value={value.voice} onChange={(voice) => set({ voice })} />
      <ModelSelect
        kind="CHAT"
        value={value.aiModel}
        onChange={(aiModel) => set({ aiModel })}
        label={t('crm.aiCall.modelLabel')}
        hint={t('crm.aiCall.modelHint')}
      />
      <AiCallWorkflowsInfo />
    </>
  );
}
