import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { InfoRow } from '@duncit/ui';
import type { CheckResult } from '../../queries';

const TITLE_ID = 'agents-aisensy-check-title';

/** What AiSensy says a number is: its phone, name, quality, tier, status and wallet balance. */
export default function CheckNumberDialog({ result, onClose }: Readonly<{ result: CheckResult | null; onClose: () => void }>) {
  const { t } = useTranslation();
  const dash = t('agents.whatsappBots.check.unknown');
  const rows: [string, string][] = result
    ? [
        [t('agents.whatsappBots.check.phone'), result.phone || dash],
        [t('agents.whatsappBots.check.name'), result.name || dash],
        [t('agents.whatsappBots.check.quality'), result.quality || dash],
        [t('agents.whatsappBots.check.tier'), result.tier || dash],
        [t('agents.whatsappBots.check.status'), result.status || dash],
        [t('agents.whatsappBots.check.balance'), t('agents.whatsappBots.check.balanceValue', { vars: { amount: result.balance, currency: result.currency } })],
      ]
    : [];
  return (
    <Dialog open={!!result} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={TITLE_ID}>
      <DialogTitle id={TITLE_ID}>{t('agents.whatsappBots.check.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={1} data-testid="agents-aisensy-check">
          {rows.map(([label, value]) => (
            <InfoRow key={label} label={label} value={value} />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
