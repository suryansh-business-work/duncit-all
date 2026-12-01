import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { useBulkCheck } from './useBulkCheck';

/** Pick a CSV or Excel file; the server checks every address in it as a background task. */
export function BulkCheckCard({ running }: Readonly<{ running: number }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const bulk = useBulkCheck();
  return (
    <Card title={t('crm.emailVerifier.bulkTitle')} testID="email-bulk">
      <Text color="$muted" fontSize="$2">
        {t('crmApp.emailVerifier.bulkSubtitle')}
      </Text>
      <XStack>
        <DuncitButton
          label={bulk.busy ? t('crm.emailVerifier.uploading') : t('crm.emailVerifier.chooseFile')}
          onPress={() =>
            fireAndForget(bulk.pickFile(), logs.crmApp, 'crm-app/EmailVerifier', 'pickFile')
          }
          loading={bulk.busy}
          variant="outline"
          icon={
            <MaterialIcons name="upload-file" size={MOBILE.iconSm} color={theme.accentText?.val} />
          }
          testID="email-bulk-upload"
        />
      </XStack>
      {bulk.error ? (
        <StatusBox tone="danger" message={bulk.error} testID="email-bulk-error" />
      ) : null}
      {bulk.started === null ? null : (
        <StatusBox
          tone="success"
          message={t('crmApp.emailVerifier.bulkStarted', { count: bulk.started })}
          testID="email-bulk-started"
        />
      )}
      {running > 0 ? (
        <StatusBox
          tone="info"
          message={t('crm.emailVerifier.bulkRunning', { count: running })}
          testID="email-bulk-running"
        />
      ) : null}
    </Card>
  );
}
