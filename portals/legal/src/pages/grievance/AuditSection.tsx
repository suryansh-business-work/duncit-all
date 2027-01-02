import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { SAVE_DARK_PATTERN_AUDIT } from '../../graphql/grievance';
import AuditCertificateForm, { type AuditCertificateInput, type DarkPatternAudit } from './audit-certificate';

/** Duncit's yearly dark-pattern self-audit, which the apps publish as a certificate. */
export default function AuditSection({ saved }: Readonly<{ saved: DarkPatternAudit }>) {
  const { t } = useTranslation();
  // The record has no id to be normalised by, so the page reads it again.
  const [save, { loading }] = useMutation(SAVE_DARK_PATTERN_AUDIT, {
    refetchQueries: ['GrievanceOfficer'],
    awaitRefetchQueries: true,
  });
  const submit = async (input: AuditCertificateInput) => {
    try {
      await save({ variables: { input } });
      notifySuccess(t('legal.audit.saved'));
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };
  return (
    <SectionCard title={t('legal.audit.title')}>
      <AuditCertificateForm saved={saved} saving={loading} onSubmit={submit} />
    </SectionCard>
  );
}
