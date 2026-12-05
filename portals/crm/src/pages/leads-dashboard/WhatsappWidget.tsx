import { Alert, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/shell';
import type { LeadsDashboard } from '../../api/leadsDashboard.gql';
import SliceBars from './SliceBars';
import { COLOURS, sliceRows } from './widgetRows';

/**
 * The WhatsApp leads by stage, with how many have replied. WhatsApp leads carry
 * no lead type, assignee, source or priority, so while one of those is picked
 * they are left out, and the widget says why instead of showing zeros.
 */
export default function WhatsappWidget({ whatsapp }: Readonly<{ whatsapp: LeadsDashboard['whatsapp'] }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!whatsapp) {
    return (
      <Alert severity="info" data-testid="dash-whatsapp-left-out">
        {t('crmLeadsDash.whatsappLeftOut')}
      </Alert>
    );
  }
  return (
    <Stack spacing={1}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="dash-whatsapp-replied">
        {t('crmLeadsDash.replied', { count: whatsapp.replied, vars: { count: whatsapp.replied } })}
      </Typography>
      <SliceBars rows={sliceRows(t, theme, whatsapp.by_stage, { group: 'waStage', colours: COLOURS.WA_STAGE })} testId="dash-whatsapp" />
    </Stack>
  );
}
