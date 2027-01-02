import { useMutation, useQuery } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { LegalDetailsForm } from '@duncit/forms';
import type { LegalDetailsKind } from '@duncit/forms/schemas';
import { DarkPatternAuditForm, useTranslation, type DarkPatternAudit } from '@duncit/shell';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { runAction } from '../../lib/actions';
import { SAVE_STORE_AUDIT, SAVE_STORE_LEGAL_INFO, SAVE_STORE_OFFICER, STORE_LEGAL_INFO, type StoreLegalInfoData } from './queries';

/** The store's own wording for the shared self-audit form. */
const AUDIT_KEYS = {
  hint: 'ecommPortal.legalDetails.auditHint',
  current: 'ecommPortal.legalDetails.auditCurrent',
  expired: 'ecommPortal.legalDetails.auditExpired',
  auditedOn: 'ecommPortal.legalDetails.auditedOn',
  certifiedBy: 'ecommPortal.legalDetails.certifiedBy',
  certifiedByHint: 'ecommPortal.legalDetails.certifiedByHint',
  save: 'ecommPortal.legalDetails.auditSave',
  neededDate: 'ecommPortal.legalDetails.auditNeededDate',
  future: 'ecommPortal.legalDetails.auditFuture',
  neededName: 'ecommPortal.legalDetails.auditNeededName',
};

interface DetailsSectionProps {
  kind: LegalDetailsKind;
  title: string;
  document: DocumentNode;
  saved: object;
  updatedAt?: string;
}

function DetailsSection({ kind, title, document, saved, updatedAt }: Readonly<DetailsSectionProps>) {
  const { t } = useTranslation();
  // The answer is not normalised (the record has no id), so the page reads it again.
  const [save, { loading }] = useMutation(document, { refetchQueries: ['StoreLegalInfo'], awaitRefetchQueries: true });
  return (
    <SectionCard title={title}>
      <LegalDetailsForm
        kind={kind}
        t={t}
        saved={saved}
        saving={loading}
        updatedAt={updatedAt}
        onSubmit={(input) => runAction(() => save({ variables: { input } }), t('ecommPortal.common.saved'))}
      />
    </SectionCard>
  );
}

function AuditSection({ saved }: Readonly<{ saved: DarkPatternAudit }>) {
  const { t } = useTranslation();
  const [save, { loading }] = useMutation(SAVE_STORE_AUDIT, { refetchQueries: ['StoreLegalInfo'], awaitRefetchQueries: true });
  return (
    <SectionCard title={t('ecommPortal.legalDetails.audit')}>
      <DarkPatternAuditForm
        t={t}
        keys={AUDIT_KEYS}
        saved={saved}
        saving={loading}
        onSubmit={(input) => runAction(() => save({ variables: { input } }), t('ecommPortal.legalDetails.auditSaved'))}
      />
    </SectionCard>
  );
}

/** Who runs the pet store and who answers its complaints, as the store publishes them. */
export default function LegalDetailsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error } = useQuery<StoreLegalInfoData>(STORE_LEGAL_INFO, { fetchPolicy: 'cache-and-network' });
  const info = data?.storeLegalInfo;
  return (
    <Stack spacing={3}>
      <PageHeader title={t('ecommPortal.nav.legalDetails')} subtitle={t('ecommPortal.legalDetails.subtitle')} />
      <QueryGuard loading={loading && !info} error={error}>
        {() =>
          info && (
            <Stack spacing={3}>
              <DetailsSection
                kind="entity"
                title={t('ecommPortal.legalDetails.business')}
                document={SAVE_STORE_LEGAL_INFO}
                saved={info}
                updatedAt={info.updated_at ? formatDateTime(new Date(info.updated_at)) : ''}
              />
              <DetailsSection kind="officer" title={t('ecommPortal.legalDetails.officer')} document={SAVE_STORE_OFFICER} saved={info.officer} />
              <AuditSection saved={info.dark_pattern_audit} />
            </Stack>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
