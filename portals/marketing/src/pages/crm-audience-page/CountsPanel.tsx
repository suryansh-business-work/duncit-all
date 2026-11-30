import { Alert, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { leadTypeLabel } from './labels';
import type { CrmAudienceCounts } from './types';

interface Props {
  counts: CrmAudienceCounts | null;
  loading: boolean;
  /** Why there is nothing to show instead. */
  message?: string;
}

/** How big an audience is, how it splits, and how much of it can be written to. */
export default function CountsPanel({ counts, loading, message }: Readonly<Props>) {
  const { t } = useTranslation();
  if (message) return <Alert severity="info">{message}</Alert>;
  if (!counts) return <Typography variant="body2">{loading ? t('marketing.crmAudience.counting') : ''}</Typography>;
  const n = (value: number) => value.toLocaleString();
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }} role="status" data-testid="crm-audience-counts">
      <Chip color="primary" label={t('marketing.crmAudience.previewTotal', { vars: { count: n(counts.total) } })} />
      {counts.by_type.map((row) => (
        <Chip key={row.lead_type} variant="outlined" label={`${leadTypeLabel(t, row.lead_type)} · ${n(row.count)}`} />
      ))}
      <Chip label={t('marketing.crmAudience.previewWithEmail', { vars: { count: n(counts.with_email) } })} />
      <Chip label={t('marketing.crmAudience.previewWithWhatsapp', { vars: { count: n(counts.with_whatsapp) } })} />
      <Chip label={t('marketing.crmAudience.previewUniqueEmails', { vars: { count: n(counts.unique_emails) } })} />
    </Stack>
  );
}
