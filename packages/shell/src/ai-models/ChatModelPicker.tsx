import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { AiChatProvider, OpenAiModelKind } from '@duncit/gql-types';
import { useTranslation } from '../i18n/useTranslation';
import { AI_CHAT_MODEL_PROVIDERS, type ChatProviderOption } from './chatModelQueries';
import { EffortSelect } from './EffortSelect';
import type { ChatModelChoice } from './useChatModelChoice';

export interface ChatModelPickerProps {
  value: ChatModelChoice;
  onChange: (next: ChatModelChoice) => void;
  /** The kind of work the OpenAI list is filtered to. */
  kind?: OpenAiModelKind;
  disabled?: boolean;
}

/** A stored model that the provider no longer offers falls back to its default. */
function modelOf(provider: ChatProviderOption | undefined, model: string): string {
  if (!provider) return '';
  if (provider.models.some((item) => item.id === model)) return model;
  return provider.models.some((item) => item.id === provider.default_model) ? provider.default_model : (provider.models[0]?.id ?? '');
}

/**
 * Pick who answers a chat, in three steps: the provider (Anthropic or
 * OpenAI), then a model that provider offers right now — read live, with its
 * default preselected — then an effort when that model takes one.
 */
export function ChatModelPicker({ value, onChange, kind = 'CHAT', disabled = false }: Readonly<ChatModelPickerProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(AI_CHAT_MODEL_PROVIDERS, { variables: { kind }, fetchPolicy: 'cache-and-network' });
  const providers = data?.aiChatModelProviders ?? [];
  const provider = providers.find((item) => item.provider === value.provider);
  const model = modelOf(provider, value.model);
  const option = provider?.models.find((item) => item.id === model);
  const effort = option?.efforts.includes(value.effort) ? value.effort : '';

  // Preload: once the list is in, the pick names a model the provider really offers.
  useEffect(() => {
    if (provider && (model !== value.model || effort !== value.effort)) onChange({ provider: value.provider, model, effort });
  }, [provider, model, effort, value, onChange]);

  const pickProvider = (next: AiChatProvider) => onChange({ provider: next, model: modelOf(providers.find((item) => item.provider === next), ''), effort: '' });
  let notice = '';
  if (error) notice = t('shell.chatModel.loadFailed', { vars: { reason: error.message } });
  else if (provider && !provider.configured) notice = t('shell.chatModel.notConfigured', { vars: { provider: provider.label } });
  else if (provider?.error) notice = t('shell.chatModel.loadFailed', { vars: { reason: provider.error } });
  else if (provider && provider.models.length === 0) notice = t('shell.chatModel.noModels', { vars: { provider: provider.label } });

  return (
    <Stack spacing={0.75} data-testid="chat-model-picker">
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        <TextField
          select
          size="small"
          label={t('shell.chatModel.provider')}
          value={providers.length > 0 ? value.provider : ''}
          onChange={(e) => pickProvider(e.target.value as AiChatProvider)}
          disabled={disabled || providers.length === 0}
          sx={{ minWidth: 130, flex: '0 0 auto' }}
          slotProps={{ htmlInput: { 'data-testid': 'chat-model-provider' } }}
        >
          {providers.map((item) => (
            <MenuItem key={item.provider} value={item.provider}>
              {item.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label={t('shell.chatModel.model')}
          value={option ? model : ''}
          onChange={(e) => onChange({ provider: value.provider, model: e.target.value, effort: '' })}
          disabled={disabled || loading || !option}
          sx={{ minWidth: 180, flex: '1 1 180px' }}
          slotProps={{ htmlInput: { 'data-testid': 'chat-model-model' } }}
        >
          {(provider?.models ?? []).map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.label}
            </MenuItem>
          ))}
        </TextField>
        <EffortSelect
          efforts={option?.efforts ?? []}
          value={effort}
          automatic={option?.default_effort || undefined}
          onChange={(next) => onChange({ provider: value.provider, model, effort: next })}
          disabled={disabled}
          sx={{ minWidth: 130, flex: '0 0 auto' }}
        />
      </Stack>
      {notice ? (
        <Typography role="status" variant="caption" sx={{ color: 'warning.main' }}>
          {notice}
        </Typography>
      ) : null}
    </Stack>
  );
}
