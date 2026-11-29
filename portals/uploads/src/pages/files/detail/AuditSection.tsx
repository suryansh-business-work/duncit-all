import { Stack, Typography } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { EM_DASH } from '@duncit/table';
import { InfoRow } from '@duncit/ui';
import { formatCount } from '../../../lib/format';
import { SCAN_ACTION, SCAN_RISK, SCAN_STATUS, vocabularyLabel } from '../../../lib/labels';
import type { FileDetail } from './queries';

interface AuditSectionProps {
  file: FileDetail;
  /** Shown only to the roles that may rescan. */
  canRescan: boolean;
  rescanning: boolean;
  onRescan: () => void;
}

/**
 * The file's AI audit — AI Monitoring's latest check of its URL. Only images
 * are checked, so anything else says it is not scanned; an image that was never
 * checked can be sent for a scan by the roles that may.
 */
export default function AuditSection({ file, canRescan, rescanning, onRescan }: Readonly<AuditSectionProps>) {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const scan = file.scan;
  const isImage = file.kind === 'IMAGE';
  const showRescan = canRescan && isImage && file.status === 'ACTIVE';

  return (
    <Stack spacing={1} data-testid="uploads-audit">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle2" component="h3">
          {t('uploads.audit.title')}
        </Typography>
        {showRescan ? (
          <DuncitButton size="small" variant="outlined" startIcon={<ReplayIcon />} disabled={rescanning} onClick={onRescan} data-testid="uploads-rescan">
            {rescanning ? t('uploads.audit.rescanning') : t('uploads.audit.rescan')}
          </DuncitButton>
        ) : null}
      </Stack>
      {scan ? (
        <Stack spacing={1}>
          <InfoRow variant="inline" label={t('uploads.audit.status')} value={vocabularyLabel(SCAN_STATUS, scan.status, t)} />
          <InfoRow variant="inline" label={t('uploads.audit.risk')} value={vocabularyLabel(SCAN_RISK, scan.risk, t)} />
          <InfoRow variant="inline" label={t('uploads.audit.action')} value={vocabularyLabel(SCAN_ACTION, scan.action, t)} />
          <InfoRow variant="inline" label={t('uploads.audit.summary')} value={scan.summary || EM_DASH} />
          <InfoRow variant="inline" label={t('uploads.audit.model')} value={scan.model || EM_DASH} />
          <InfoRow
            variant="inline"
            label={t('uploads.audit.duration')}
            value={t('uploads.common.milliseconds', { vars: { ms: formatCount(scan.duration_ms, locale) } })}
          />
          <InfoRow variant="inline" label={t('uploads.audit.checkedAt')} value={scan.checked_at ? formatDateTime(scan.checked_at) : EM_DASH} />
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {isImage ? t('uploads.audit.notScannedYet') : t('uploads.audit.imagesOnly')}
        </Typography>
      )}
    </Stack>
  );
}
