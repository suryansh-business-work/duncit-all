import { Stack, Typography } from '@mui/material';
import type { MediaStore } from '@duncit/gql-types';
import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import CopyButton from '../../components/CopyButton';
import { MEDIA_STORE, vocabularyColors, vocabularyLabel } from '../../lib/labels';

const STORE_COLORS = vocabularyColors(MEDIA_STORE);

/** One stored file: which store it landed in, its URL and a copy button. */
export default function StoreResult({ url, store }: Readonly<{ url: string; store: MediaStore }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid="uploads-store-result">
      <StatusChip status={store} colorMap={STORE_COLORS} label={t('uploads.upload.landedIn', { vars: { store: vocabularyLabel(MEDIA_STORE, store, t) } })} />
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0, wordBreak: 'break-all' }}>
        {url}
      </Typography>
      <CopyButton text={url} label={t('uploads.detail.copyUrl')} />
    </Stack>
  );
}
