import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Stack, Tooltip, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '../i18n';
import { SAVE_FLOW } from '../queries';
import { savedGraphInputs } from '../graph-io';
import { BotSettingsForm, botSettingsInput, botSettingsValuesOf, type BotSettingsFormValues } from '../forms/bot-settings';
import type { AutomationFlow, WhatsappBotProvider } from '../types';
import { useBotNumbers } from './useBotNumbers';

export interface BotSettingsPanelProps {
  /** The bot as last saved — its graph is sent back unchanged with the settings. */
  flow: AutomationFlow;
  provider: WhatsappBotProvider;
  /** The saved bot came back: its settings and the issues still blocking it. */
  onSaved?: (flow: AutomationFlow) => void;
  onClose?: () => void;
}

/**
 * A WhatsApp bot's own settings, beside its canvas: which numbers it answers
 * on, test mode and its test numbers, and (OpenWA) how long a person's reply
 * keeps it quiet.
 *
 * It saves through saveAutomationFlow like the canvas does, but with the graph
 * as last SAVED, so unsaved canvas edits stay unsaved and are not sent half
 * done. What the server says still blocks the bot (no number, no test number)
 * is listed at the top.
 */
export default function BotSettingsPanel({ flow, provider, onSaved, onClose }: Readonly<BotSettingsPanelProps>) {
  const { t } = useTranslation();
  const { numbers, loading, error } = useBotNumbers(provider, flow.numbers);
  const [saveMutation, { loading: saving }] = useMutation<{ saveAutomationFlow: AutomationFlow }>(SAVE_FLOW);
  const defaultValues = useMemo(() => botSettingsValuesOf(flow), [flow]);
  const issues = flow.issues.filter((issue) => !issue.node_id);

  const save = async (values: BotSettingsFormValues) => {
    try {
      const result = await saveMutation({
        variables: {
          input: {
            id: flow.id,
            name: flow.name,
            description: flow.description,
            channel: flow.channel,
            ...savedGraphInputs(flow.nodes, flow.edges),
            ...botSettingsInput(values),
          },
        },
      });
      const saved = result.data?.saveAutomationFlow;
      if (!saved) {
        notifyError(t('ai.automation.bot.saveFailed'));
        return;
      }
      notifySuccess(t('ai.automation.bot.saved'));
      onSaved?.(saved);
    } catch (caught) {
      notifyError(parseApiError(caught, t('ai.automation.bot.saveFailed')));
    }
  };

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="automation-bot-panel">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('ai.automation.bot.title')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('ai.automation.bot.subtitle')}
          </Typography>
        </Box>
        {onClose && (
          <Tooltip title={t('ai.automation.bot.close')}>
            <span>
              <DuncitIconButton size="small" aria-label={t('ai.automation.bot.close')} onClick={onClose} data-testid="automation-bot-close">
                <CloseIcon fontSize="small" />
              </DuncitIconButton>
            </span>
          </Tooltip>
        )}
      </Stack>
      {issues.length > 0 && (
        <Alert severity="warning" data-testid="automation-bot-issues">
          <Stack component="ul" spacing={0.25} sx={{ m: 0, pl: 2 }}>
            {issues.map((issue) => (
              <li key={issue.message}>{issue.message}</li>
            ))}
          </Stack>
        </Alert>
      )}
      <QueryGuard loading={loading} error={error}>
        <BotSettingsForm
          defaultValues={defaultValues}
          numbers={numbers}
          showTakeover={provider === 'OPENWA'}
          submitting={saving}
          onSubmit={save}
        />
      </QueryGuard>
    </Stack>
  );
}
