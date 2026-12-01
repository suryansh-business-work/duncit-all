import { useQuery } from '@apollo/client/react';
import { Alert, Chip, Stack, Tooltip, Typography } from '@mui/material';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { copyToClipboard, parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { written, writtenWithFallback } from '../email-copy';
import { EMAIL_CAMPAIGN_VARIABLES, type CampaignVariable } from '../queries';

/** What the subject and the body may say about whoever reads them. Pressing one copies it. */
export default function VariablesPicker() {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ emailCampaignVariables: CampaignVariable[] }>(EMAIL_CAMPAIGN_VARIABLES);

  const copy = async (text: string) => {
    if (await copyToClipboard(text)) notifySuccess(t('marketing.campaigns.email.variableCopied', { vars: { text } }));
    else notifyError(t('marketing.campaigns.email.variableNotCopied'));
  };

  if (error) return <Alert severity="warning">{parseApiError(error, t('marketing.campaigns.email.variablesFailed'))}</Alert>;
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h3">
        {t('marketing.campaigns.email.variables')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.email.variablesHint', {
          vars: { example: writtenWithFallback('first_name', t('marketing.campaigns.email.fallbackWord')) },
        })}
      </Typography>
      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {(data?.emailCampaignVariables ?? []).map(({ name, sample }) => (
          <Tooltip key={name} title={sample ? t('marketing.campaigns.email.readsAs', { vars: { sample } }) : ''}>
            <Chip size="small" variant="outlined" clickable label={written(name)} onClick={() => copy(written(name))} sx={{ fontFamily: 'monospace' }} />
          </Tooltip>
        ))}
      </Stack>
    </Stack>
  );
}
