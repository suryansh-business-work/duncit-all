import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Button, Card, CardContent, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { CloudUpload as UploadIcon } from '@mui/icons-material';
import type { StoreAssetItem, StoreAssetStatus, StoreAssetSync } from '@duncit/gql-types';
import { notify, notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../queries';
import type { MobileApp } from '../../mobile-apps/queries';
import { STORE_ASSET_PLAN, STORE_LISTING, SYNC_STORE_ASSETS } from './queries';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
}

type ChipColor = 'default' | 'success' | 'warning' | 'info';

const STATUS_COLOR: Record<StoreAssetStatus, ChipColor> = { READY: 'info', UPLOADED: 'success', SYNCED: 'success', MISSING: 'warning' };

const STATUS_KEY: Record<StoreAssetStatus, string> = {
  READY: 'tech.storeListing.assetsReady',
  UPLOADED: 'tech.storeListing.assetsUploaded',
  SYNCED: 'tech.storeListing.assetsSynced',
  MISSING: 'tech.storeListing.assetsMissing',
};

/** Images from the repository's store folder: what is ready to go, what the listing already has, what still needs real images. */
export default function SyncAssetsCard({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const variables = { app: app.app, platform };
  const plan = useQuery<{ storeAssetPlan: StoreAssetItem[] }>(STORE_ASSET_PLAN, { variables });
  const [sync, { loading }] = useMutation<{ syncStoreAssets: StoreAssetSync }>(SYNC_STORE_ASSETS, {
    refetchQueries: [STORE_ASSET_PLAN, STORE_LISTING],
  });
  const items = plan.data?.storeAssetPlan ?? [];
  const store = platform === 'IOS' ? t('tech.storeListing.storeIos') : t('tech.storeListing.storeAndroid');
  const nothingToSend = !items.some((item) => item.status === 'READY');

  const onSync = async () => {
    const ok = await confirm({
      title: t('tech.storeListing.assetsConfirmTitle', { vars: { app: app.name, store } }),
      message: t('tech.storeListing.assetsConfirmMessage', { vars: { store } }),
      confirmLabel: t('tech.storeListing.assetsSync'),
    });
    if (!ok) return;
    try {
      const result = (await sync({ variables: { ...variables, send: true } })).data?.syncStoreAssets;
      if (!result) return;
      if (result.sent) notifySuccess(t('tech.storeListing.assetsSent', { vars: { store } }));
      else notify(t('tech.storeListing.assetsNotSent', { vars: { reason: result.send_error } }), 'warning', 8000);
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };

  return (
    <Card sx={{ maxWidth: 880, mt: 2 }} data-testid={`store-listing-assets-${platform.toLowerCase()}`}>
      <CardContent>
        <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
            {t('tech.storeListing.assetsTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('tech.storeListing.assetsHint', { vars: { store } })}
          </Typography>
          {plan.error && <Alert severity="error">{parseApiError(plan.error)}</Alert>}
          <List dense disablePadding sx={{ width: '100%' }} aria-label={t('tech.storeListing.assetsTitle')}>
            {items.map((item) => (
              <ListItem key={item.field} disableGutters data-testid={`store-asset-${item.field}`} secondaryAction={<Chip size="small" color={STATUS_COLOR[item.status]} label={t(STATUS_KEY[item.status])} />}>
                <ListItemText primary={item.label} secondary={item.detail} sx={{ pr: 12 }} />
              </ListItem>
            ))}
          </List>
          <Button
            variant="contained"
            startIcon={<UploadIcon />}
            onClick={onSync}
            disabled={loading || plan.loading || nothingToSend}
            data-testid="store-listing-assets-sync"
          >
            {loading ? t('tech.storeListing.assetsSyncing') : t('tech.storeListing.assetsSync')}
          </Button>
          {nothingToSend && !plan.loading && !plan.error && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('tech.storeListing.assetsNothingReady')}
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
