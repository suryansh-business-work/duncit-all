import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { verificationOnFile } from '@duncit/verification';
import { useTranslation as useVerificationTranslation, VerificationCardShell } from '@duncit/verification/mui';

import { CRM_LEAD_VERIFICATIONS, type LeadVerificationsResult } from './queries';

export type LeadVerificationEntity = 'VENUE_LEAD' | 'HOST_LEAD' | 'ECOMM_LEAD' | 'CREATOR_LEAD' | 'COMMUNITY_LEAD';

/**
 * Read-only: the matched account's rows, each with its status, the vendor's or
 * bank's finding and the masked number on file. Deciding a row stays with an
 * admin in User Management.
 */
export default function LeadVerificationList({ entity, leadId }: Readonly<{ entity: LeadVerificationEntity; leadId: string }>) {
  const { t } = useTranslation();
  const { t: tv } = useVerificationTranslation();
  const { data, loading, error } = useQuery<LeadVerificationsResult>(CRM_LEAD_VERIFICATIONS, {
    variables: { entity_type: entity, lead_id: leadId },
    fetchPolicy: 'cache-and-network',
  });

  if (loading && !data) return <QueryGuard loading spinnerSx={{ py: 4 }} />;
  if (error) return <Alert severity="error">{error.message || t('crm.verification.loadFailed')}</Alert>;
  const result = data?.crmLeadVerifications;
  if (!result?.user_id) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="lead-verification-no-account">
        {t('crm.verification.noAccount')}
      </Typography>
    );
  }

  return (
    <Stack spacing={1.5} data-testid="lead-verification-list">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {t('crm.verification.matchedAccount', { vars: { name: result.full_name || t('crm.verification.unnamedAccount') } })}
      </Typography>
      {result.verifications.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crm.verification.empty')}
        </Typography>
      ) : (
        result.verifications.map((item) => {
          const onFile = verificationOnFile(item);
          return (
            <VerificationCardShell key={item.type} item={item}>
              {onFile && (
                <Typography variant="body2" sx={{ mt: 0.75 }} data-testid={`lead-verification-${item.type}-on-file`}>
                  {tv(onFile.labelKey)}: {onFile.value}
                </Typography>
              )}
            </VerificationCardShell>
          );
        })
      )}
    </Stack>
  );
}
