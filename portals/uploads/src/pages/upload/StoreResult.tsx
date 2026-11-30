import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import CopyButton from '../../components/CopyButton';
import { MEDIA_STORE, MEDIA_VISIBILITY, vocabularyColors, vocabularyLabel } from '../../lib/labels';
import type { StoredFile } from './queries';

const STORE_COLORS = vocabularyColors(MEDIA_STORE);
const VISIBILITY_COLORS = vocabularyColors(MEDIA_VISIBILITY);

/** One stored file: which store it landed in, who may open it, and its permanent URL to copy. */
export default function StoreResult({ file }: Readonly<{ file: StoredFile }>) {
  const { t } = useTranslation();
  const store = vocabularyLabel(MEDIA_STORE, file.storage, t);
  return (
    <Stack spacing={1} data-testid="uploads-store-result">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <StatusChip status={file.storage} colorMap={STORE_COLORS} label={t('uploads.upload.landedIn', { vars: { store } })} />
        <StatusChip status={file.visibility} colorMap={VISIBILITY_COLORS} label={vocabularyLabel(MEDIA_VISIBILITY, file.visibility, t)} variant="outlined" />
      </Stack>
      {file.public_url ? (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-all' }}>
            {file.public_url}
          </Typography>
          <CopyButton text={file.public_url} label={t('uploads.detail.copyUrl')} />
        </Stack>
      ) : (
        <Alert severity="info">{t('uploads.upload.privateStored')}</Alert>
      )}
      {file.duplicate ? <Alert severity="info">{t('uploads.upload.duplicate')}</Alert> : null}
    </Stack>
  );
}
