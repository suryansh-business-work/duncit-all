import { Modal } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { waExtractionView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { RADII } from '@/constants/design';
import type { WaJob } from '@/features/whatsapp-generator/extractionStore';
import { useTranslation } from '@/hooks/useTranslation';
import { navigationRef } from '@/navigation/navigationRef';

interface Props {
  job: WaJob;
  open: boolean;
  onClose: () => void;
}

/**
 * The extraction summary — the portal's stats dialog. It creates no leads;
 * the WhatsApp Leads are one tap away.
 */
export function ExtractionDetails({ job, open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows: [string, string][] = [
    [t('crmWaGen.job.status'), t(waExtractionView(job.status).labelKey)],
    [t('crmWaGen.job.communities'), String(job.communities)],
    [t('crmWaGen.job.groups'), String(job.groups)],
    [t('crmWaGen.job.processed'), `${job.processed} / ${job.total}`],
    [t('crmWaGen.job.members'), String(job.members)],
    [t('crmWaGen.job.valid'), String(job.valid)],
    [t('crmWaGen.job.hidden'), String(job.hidden)],
    [t('crmWaGen.job.named'), String(job.named)],
    [t('crmWaGen.job.alreadyLeads'), String(job.already_leads)],
    [t('crmWaGen.job.duncitUsers'), String(job.duncit_users)],
  ];
  const openLeads = () => {
    onClose();
    if (navigationRef.isReady()) navigationRef.navigate('UserLeads');
  };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <YStack flex={1} justifyContent="center" padding="$5" backgroundColor="$scrim">
        <YStack
          role="alertdialog"
          aria-label={t('crm.tools.extractionSummary')}
          backgroundColor="$surface"
          borderRadius={RADII.lg}
          borderWidth={1}
          borderColor="$borderColor"
          padding="$5"
          gap="$2"
          testID="wa-extraction-summary"
        >
          <Text fontWeight="700" fontSize="$6" role="heading" marginBottom="$1">
            {t('crm.tools.extractionSummary')}
          </Text>
          {rows.map(([label, value]) => (
            <XStack key={label} justifyContent="space-between" gap="$3">
              <Text flex={1} color="$muted">
                {label}
              </Text>
              <Text fontWeight="700">{value}</Text>
            </XStack>
          ))}
          <Text color="$muted" fontSize="$2">
            {t('crmWaGen.extract.noLeads')}
          </Text>
          {job.error ? (
            <Text color="$danger" role="alert" testID="wa-extraction-summary-error">
              {job.error}
            </Text>
          ) : null}
          <YStack gap="$2" marginTop="$3">
            <DuncitButton
              label={t('shell.nav.whatsappLeads')}
              onPress={openLeads}
              variant="outline"
              fullWidth
              testID="wa-extraction-leads"
            />
            <DuncitButton
              label={t('shell.common.close')}
              onPress={onClose}
              variant="ghost"
              fullWidth
              testID="wa-extraction-summary-close"
            />
          </YStack>
        </YStack>
      </YStack>
    </Modal>
  );
}
