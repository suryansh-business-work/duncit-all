import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { AppBuildApp, AppBuildPlatform } from '../../app-builds/queries';
import { PreflightChecks } from '../release/PreflightFacts';
import { DeclarationActions } from './DeclarationActions';
import { useStoreChecklist } from './useStoreChecklist';

interface Props {
  app: AppBuildApp;
  appName: string;
  platform: AppBuildPlatform;
  onClose: () => void;
}

/**
 * Every item a store wants before a release, pass or fail, each with the exact
 * fix. The release button elsewhere stays off while anything here blocks; the
 * server checks the same list again when the release is pressed.
 */
export default function StoreChecklistDialog({ app, appName, platform, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { checklist, error, recording, declare, recheck } = useStoreChecklist(app, platform);
  const store = t(platform === 'IOS' ? 'techMobile.storeNameIos' : 'techMobile.storeNameAndroid');
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth data-testid="checklist-dialog" aria-labelledby="checklist-title">
      <DialogTitle id="checklist-title">{t('techMobile.preflightTitle', { vars: { app: appName, store } })}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {!checklist && !error && <Skeleton height={320} data-testid="checklist-loading" />}
        {checklist && (
          <Stack spacing={2}>
            <Alert severity={checklist.can_submit ? 'success' : 'error'} data-testid="checklist-verdict">
              {t(checklist.can_submit ? 'techMobile.preflightReady' : 'techMobile.preflightBlocked')}
            </Alert>
            {checklist.build_no ? (
              <Alert severity="info">{t('techMobile.preflightBuild', { vars: { build: checklist.build_no, version: checklist.version } })}</Alert>
            ) : (
              <Alert severity="warning">{t('techMobile.preflightNoBuild')}</Alert>
            )}
            <PreflightChecks
              checks={checklist.items}
              action={(item) => <DeclarationActions item={item} declarations={checklist.declarations} busy={recording} onDeclare={declare} />}
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={() => fireAndForget(recheck(), logs.portal.tech, 'StoreChecklistDialog', 'recheck')}>
          {t('techMobile.preflightRecheck')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={onClose}>
          {t('techMobile.preflightClose')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
