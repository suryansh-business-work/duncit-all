import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import {
  DarkPatternAuditForm,
  useTranslation,
  type DarkPatternAudit,
  type DarkPatternAuditInput,
} from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { SAVE_DARK_PATTERN_AUDIT } from '../../graphql/grievance';

/** The Legal portal's own wording for the shared self-audit form. */
const AUDIT_KEYS = {
  hint: 'legal.audit.hint',
  current: 'legal.audit.current',
  expired: 'legal.audit.expired',
  auditedOn: 'legal.audit.auditedOn',
  certifiedBy: 'legal.audit.certifiedBy',
  certifiedByHint: 'legal.audit.certifiedByHint',
  save: 'legal.audit.save',
  neededDate: 'legal.audit.neededDate',
  future: 'legal.audit.future',
  neededName: 'legal.audit.neededName',
};

/** Duncit's yearly dark-pattern self-audit, which the apps publish as a certificate. */
export default function AuditSection({ saved }: Readonly<{ saved: DarkPatternAudit }>) {
  const { t } = useTranslation();
  // The record has no id to be normalised by, so the page reads it again.
  const [save, { loading }] = useMutation(SAVE_DARK_PATTERN_AUDIT, {
    refetchQueries: ['GrievanceOfficer'],
    awaitRefetchQueries: true,
  });
  const submit = async (input: DarkPatternAuditInput) => {
    try {
      await save({ variables: { input } });
      notifySuccess(t('legal.audit.saved'));
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };
  return (
    <SectionCard title={t('legal.audit.title')}>
      <DarkPatternAuditForm t={t} keys={AUDIT_KEYS} saved={saved} saving={loading} onSubmit={submit} />
    </SectionCard>
  );
}
