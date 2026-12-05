import { useQuery } from '@apollo/client/react';
import { Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { AUTOMATION_FLOWS, type AutomationFlowRow, type FlowStatus } from '@duncit/automation-builder';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { WhatsappBotProvider } from '@duncit/gql-types';
import { fireAndForget, logs } from '@duncit/logs';
import { QueryGuard } from '@duncit/ui';
import type { NumberRow } from '../queries';
import { useToggleBotNumber } from './useToggleBotNumber';

interface Props {
  provider: WhatsappBotProvider;
  /** The number whose bots are shown; null keeps the dialog closed. */
  number: NumberRow | null;
  onClose: () => void;
  /** A bot was switched on or off here: read the numbers again. */
  onChanged: () => void;
}

const TITLE_ID = 'agents-bots-on-number-title';
const NONE: AutomationFlowRow[] = [];
const FLOW_STATUS_KEYS: Readonly<Record<FlowStatus, string>> = {
  DRAFT: 'ai.automation.status.DRAFT',
  ACTIVE: 'ai.automation.status.ACTIVE',
  PAUSED: 'ai.automation.status.PAUSED',
};

/** Every bot of the provider with a switch: on means it answers on this number. */
export default function BotsOnNumberDialog({ provider, number, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ automationFlows: AutomationFlowRow[] }>(AUTOMATION_FLOWS, {
    variables: { channel: 'WHATSAPP', provider },
    skip: !number,
    fetchPolicy: 'cache-and-network',
  });
  const { toggle, busy } = useToggleBotNumber(onChanged);
  const flows = data?.automationFlows ?? NONE;
  const on = new Set(number?.bots.map((bot) => bot.id));
  const numberKey = number?.key ?? '';

  return (
    <Dialog open={!!number} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={TITLE_ID}>
      <DialogTitle id={TITLE_ID}>{t('agents.whatsappBots.botsDialog.title', { vars: { number: number?.label ?? '' } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <DialogContentText>{t('agents.whatsappBots.botsDialog.intro')}</DialogContentText>
          <QueryGuard loading={loading && !data} error={data ? undefined : error}>
            {flows.length === 0 ? (
              <Typography sx={{ color: 'text.secondary' }}>{t('agents.whatsappBots.botsDialog.empty')}</Typography>
            ) : (
              <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {flows.map((flow) => (
                  <Stack component="li" key={flow.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <FormControlLabel
                      sx={{ flex: 1 }}
                      label={flow.name}
                      control={
                        <Switch
                          checked={on.has(flow.id)}
                          disabled={busy !== null}
                          onChange={(event) => fireAndForget(toggle(flow.id, numberKey, event.target.checked), logs.portal.agents, 'BotsOnNumber', 'toggle')}
                        />
                      }
                    />
                    <Chip size="small" label={t(FLOW_STATUS_KEYS[flow.status])} />
                  </Stack>
                ))}
              </Stack>
            )}
          </QueryGuard>
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
