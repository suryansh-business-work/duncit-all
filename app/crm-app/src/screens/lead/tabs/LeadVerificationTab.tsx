import { Text, YStack } from 'tamagui';

import { CrmAppLeadVerificationsDocument } from '@/graphql/leadVerification';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { DetailCard } from './parts/DetailCard';
import { TabLoad } from './parts/TabLoad';
import type { LeadTabProps } from './parts/tabTypes';
import { VerificationAccordion } from './parts/VerificationAccordion';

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
            <VerificationAccordion key={item.type} item={item} />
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
