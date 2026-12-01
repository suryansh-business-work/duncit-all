import { Dialog, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import type { WaExtraction } from '../../whatsappQueries';
import { useTranslation } from '@duncit/shell';
import { statusTitleKey } from './status';

export default function StatsDialog({ job, open, onClose }: Readonly<{ job: WaExtraction; open: boolean; onClose: () => void }>) {
  const { t } = useTranslation();
  const rows: [string, number | string][] = [
    [t('crmWaGen.job.status'), t(statusTitleKey(job.status))],
    [t('crmWaGen.job.communities'), job.communities],
    [t('crmWaGen.job.groups'), job.groups],
    [t('crmWaGen.job.processed'), `${job.processed} / ${job.total}`],
    [t('crmWaGen.job.members'), job.members],
    [t('crmWaGen.job.valid'), job.valid],
    [t('crmWaGen.job.hidden'), job.hidden],
    [t('crmWaGen.job.named'), job.named],
    [t('crmWaGen.job.alreadyLeads'), job.already_leads],
    [t('crmWaGen.job.duncitUsers'), job.duncit_users],
  ];
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('crm.tools.extractionSummary')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1}>
          {rows.map(([label, value]) => (
            <Stack key={label} direction="row" sx={{
              justifyContent: "space-between"
            }}>
              <Typography variant="body2" sx={{
                color: "text.secondary"
              }}>{label}</Typography>
              <Typography variant="body2" sx={{
                fontWeight: 700
              }}>{value}</Typography>
            </Stack>
          ))}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('crmWaGen.extract.noLeads')}
          </Typography>
          {job.error && <Typography variant="body2" color="error" role="alert">{job.error}</Typography>}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
