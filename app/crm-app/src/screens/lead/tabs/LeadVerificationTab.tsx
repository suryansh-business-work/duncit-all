import { Text, XStack, YStack } from 'tamagui';
import type { CrmTone } from '@duncit/utils';
import {
  rejectReasonOf,
  STATUS_META,
  VERIFICATION_LABEL_KEYS,
  vendorCheckNoteKey,
  verificationOnFile,
  type VerificationTone,
} from '@duncit/verification';

import { SURFACE } from '@/components/surface';
import { ToneChip } from '@/components/ToneChip';
import type { CrmAppLeadVerificationsQuery } from '@/generated/graphql/graphql';
import { CrmAppLeadVerificationsDocument } from '@/graphql/leadVerification';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailCard } from './parts/DetailCard';
import { TabLoad } from './parts/TabLoad';
import type { LeadTabProps } from './parts/tabTypes';

type Row = CrmAppLeadVerificationsQuery['crmLeadVerifications']['verifications'][number];

/** The shared verification tone in the app's chip colours (the portal's chip colours). */
const TONE: Record<VerificationTone, CrmTone> = {
  neutral: 'default',
  pending: 'warning',
  success: 'success',
  error: 'error',
};

function VerificationRow({ item }: Readonly<{ item: Row }>) {
  const { t } = useTranslation();
  const meta = STATUS_META[item.status];
  const reason = rejectReasonOf(item);
  const vendorNote = vendorCheckNoteKey(item);
  const recordName = vendorNote ? item.vendor_check?.registered_name : null;
  const onFile = verificationOnFile(item);
  return (
    <YStack {...SURFACE} gap="$1" testID={`verification-${item.type}`}>
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <Text fontWeight="700">{t(VERIFICATION_LABEL_KEYS[item.type])}</Text>
        <ToneChip
          label={t(meta.labelKey)}
          tone={TONE[meta.tone]}
          testID={`verification-status-${item.type}`}
        />
      </XStack>
      {reason ? (
        <Text color="$danger" fontSize="$2" testID={`verification-${item.type}-reject-reason`}>
          {reason}
        </Text>
      ) : null}
      {vendorNote ? (
        <Text color="$muted" fontSize="$2" testID={`verification-${item.type}-vendor-note`}>
          {t(vendorNote)}
        </Text>
      ) : null}
      {recordName ? (
        <Text color="$muted" fontSize="$2" testID={`verification-${item.type}-record-name`}>
          {t('verification.recordName')}: {recordName}
        </Text>
      ) : null}
      {onFile ? (
        <Text fontSize="$2" testID={`lead-verification-${item.type}-on-file`}>
          {t(onFile.labelKey)}: {onFile.value}
        </Text>
      ) : null}
    </YStack>
  );
}

/**
 * The portal's Verification tab, on every lead kind: the verifications of the
 * Duncit account matched to this lead by phone or email, read-only — an admin
 * decides each row in User Management.
 */
export function LeadVerificationTab({ kind, id }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  const query = useGqlQuery(
    CrmAppLeadVerificationsDocument,
    { entity_type: kind, lead_id: id },
    { fallbackError: t('crm.verification.loadFailed') },
  );
  const result = query.data?.crmLeadVerifications;
  if (!result) return <TabLoad query={query} />;
  return (
    <DetailCard
      title={t('crm.verification.tabLabel')}
      subtitle={t('crm.verification.subtitle')}
      icon="verified-user"
      testID="lead-verification-tab"
    >
      {result.user_id ? (
        <YStack gap="$2" testID="lead-verification-list">
          <Text fontWeight="600">
            {t('crm.verification.matchedAccount', {
              vars: { name: result.full_name || t('crm.verification.unnamedAccount') },
            })}
          </Text>
          {result.verifications.length === 0 ? (
            <Text color="$muted">{t('crm.verification.empty')}</Text>
          ) : null}
          {result.verifications.map((item) => (
            <VerificationRow key={item.type} item={item} />
          ))}
        </YStack>
      ) : (
        <Text color="$muted" testID="lead-verification-no-account">
          {t('crm.verification.noAccount')}
        </Text>
      )}
    </DetailCard>
  );
}
