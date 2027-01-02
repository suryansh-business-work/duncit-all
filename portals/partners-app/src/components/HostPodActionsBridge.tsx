import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { buildSlotLabels } from '@duncit/slots';
import { MediaListField } from '@duncit/media-picker';
import { podFeedbackPath, podMediaPath, shellPodMediaLabels } from '@duncit/utils';
import {
  HostPodActionsProvider,
  shellHostPodLabels,
  type MediaFieldRenderProps,
} from '@duncit/host-pod-actions';
import { useHeldValue } from '@duncit/ui';
import { urlConfigs } from '../config/url-configs';

interface Toast {
  message: string;
  severity: 'success' | 'error';
}

/**
 * The Partners console's half of `@duncit/host-pod-actions`.
 *
 * The dialogs are shared with mWeb; what differs here is the media field (the
 * portal's ImageKit list field), and where the rating link points — this portal
 * has no rating page of its own, so both the link and the "open" action go to
 * mWeb, which is where a guest fills the form in.
 *
 * Every part of this console that mounts one of those dialogs sits inside it:
 * the host's pod list, and the Club Admin's attendance board — a club admin who
 * hosts a pod in their own club reads that board as its HOST, scanner and all.
 * The toast below is the one both of them report through.
 */
export default function HostPodActionsBridge({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useTranslation();
  const [toast, setToast] = useState<Toast | null>(null);
  const shownToast = useHeldValue(toast);
  const labels = useMemo(() => shellHostPodLabels(t), [t]);
  const slotLabels = useMemo(() => buildSlotLabels(t, 'shell.slots'), [t]);
  const podMediaLabels = useMemo(() => shellPodMediaLabels(t), [t]);

  const renderMediaField = useCallback(
    ({ value, onChange, error, label, folder, deviceOnly }: Readonly<MediaFieldRenderProps>) => (
      <MediaListField
        label={label}
        value={value}
        onChange={onChange}
        folder={folder}
        helperText={error}
        deviceOnly={deviceOnly}
      />
    ),
    [],
  );

  const openExternally = useCallback((path: string) => {
    globalThis.open(`${urlConfigs.mwebUrl}${path}`, '_blank', 'noopener,noreferrer');
  }, []);

  const notifySuccess = useCallback(
    (message: string) => setToast({ message, severity: 'success' }),
    [],
  );
  const notifyError = useCallback((message: string) => setToast({ message, severity: 'error' }), []);

  return (
    <HostPodActionsProvider
      labels={labels}
      slotLabels={slotLabels}
      podMediaLabels={podMediaLabels}
      renderMediaField={renderMediaField}
      onViewProfile={openExternally}
      linkBaseUrl={urlConfigs.mwebUrl}
      onOpenFeedback={(podId) => openExternally(podFeedbackPath(podId))}
      onOpenPodMedia={(podId) => openExternally(podMediaPath(podId))}
      notifySuccess={notifySuccess}
      notifyError={notifyError}
    >
      {children}
      <Snackbar
        open={!!toast}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={shownToast?.severity ?? 'success'}
          variant="filled"
          onClose={() => setToast(null)}
          data-testid="host-pod-actions-toast"
        >
          {shownToast?.message}
        </Alert>
      </Snackbar>
    </HostPodActionsProvider>
  );
}
