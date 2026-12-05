import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import type { DashboardOrder } from '@/features/dashboard/useDashboardOrder';
import { useTranslation } from '@/hooks/useTranslation';
import { shareTextFile } from '@/services/files';

const SCOPE = 'crm-app/Dashboard';

interface Props {
  order: DashboardOrder;
  /** The numbers on screen as a CSV; null until they are read. */
  csv: (() => string) | null;
  /** The shared file's name. */
  fileName?: string;
}

/** Share the numbers on screen as a file, and arrange the sections: the portal dashboard's toolbar. */
export function DashboardTools({ order, csv, fileName = 'crm-dashboard.csv' }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [resetting, setResetting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const run = (work: Promise<unknown>, step: string) =>
    fireAndForget(work, logs.crmApp, SCOPE, step);
  const icon = (name: 'share' | 'dashboard-customize') => (
    <MaterialIcons name={name} size={MOBILE.iconSm} color={theme.accentText?.val} />
  );

  const share = async () => {
    if (!csv || sharing) return;
    setSharing(true);
    setShareError(null);
    try {
      const shared = await shareTextFile(csv(), fileName, 'text/csv');
      if (!shared) setShareError(t('crmApp.listTools.cannotShare'));
    } catch (error) {
      logs.crmApp.warn(SCOPE, 'share', { error });
      setShareError(t('shell.dashboard.downloadFailed'));
    } finally {
      setSharing(false);
    }
  };

  return (
    <YStack gap="$2">
      {order.editing ? (
        <>
          <Text fontWeight="700" role="heading">
            {t('shell.dashboard.editing')}
          </Text>
          <Text color="$muted" fontSize="$2">
            {t('crmApp.dashboard.arrangeHint')}
          </Text>
          <XStack gap="$2" flexWrap="wrap">
            <DuncitButton
              label={t('shell.dashboard.save')}
              onPress={() => run(order.save(), 'save')}
              disabled={!order.dirty}
              loading={order.busy}
              size="sm"
              testID="dashboard-save"
            />
            <DuncitButton
              label={t('shell.dashboard.cancel')}
              onPress={order.cancelEditing}
              disabled={order.busy}
              variant="ghost"
              size="sm"
              testID="dashboard-cancel"
            />
            <DuncitButton
              label={t('shell.dashboard.reset')}
              onPress={() => setResetting(true)}
              disabled={order.busy}
              variant="ghost"
              tone="danger"
              size="sm"
              testID="dashboard-reset"
            />
          </XStack>
        </>
      ) : (
        <XStack gap="$2" flexWrap="wrap">
          <DuncitButton
            label={t('crmApp.dashboard.share')}
            onPress={() => run(share(), 'share')}
            disabled={csv === null}
            loading={sharing}
            variant="outline"
            size="sm"
            icon={icon('share')}
            testID="dashboard-share"
          />
          <DuncitButton
            label={t('shell.dashboard.customise')}
            onPress={order.startEditing}
            variant="outline"
            size="sm"
            icon={icon('dashboard-customize')}
            testID="dashboard-customise"
          />
        </XStack>
      )}
      {shareError ? (
        <StatusBox tone="danger" message={shareError} testID="dashboard-share-error" />
      ) : null}
      {order.error ? (
        <StatusBox tone="warning" message={order.error} testID="dashboard-layout-error" />
      ) : null}
      <ConfirmDialog
        open={resetting}
        title={t('shell.dashboard.resetTitle')}
        message={t('shell.dashboard.resetBody')}
        confirmLabel={t('shell.dashboard.resetConfirm')}
        cancelLabel={t('shell.dashboard.cancel')}
        danger
        busy={order.busy}
        onConfirm={() =>
          run(
            order.reset().finally(() => setResetting(false)),
            'reset',
          )
        }
        onCancel={() => setResetting(false)}
        testID="dashboard-reset-dialog"
      />
    </YStack>
  );
}
