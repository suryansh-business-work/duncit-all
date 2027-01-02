import type { DocumentNode } from 'graphql';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { LegalDetailsForm } from '@duncit/forms';
import type { LegalDetailsKind, LegalDetailsValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import {
  GRIEVANCE_OFFICER,
  SAVE_GRIEVANCE_OFFICER,
  SAVE_LEGAL_INFO,
  type PublishedLegalDetails,
} from '../../graphql/grievance';
import AuditSection from './AuditSection';

interface DetailsSectionProps {
  kind: LegalDetailsKind;
  title: string;
  document: DocumentNode;
  saved: { updated_at: string | null };
}

function DetailsSection({ kind, title, document, saved }: Readonly<DetailsSectionProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  // The records have no id to be normalised by, so the page reads them again.
  const [save, { loading }] = useMutation(document, {
    refetchQueries: ['GrievanceOfficer'],
    awaitRefetchQueries: true,
  });
  const submit = async (input: LegalDetailsValues) => {
    try {
      await save({ variables: { input } });
      notifySuccess(t('legal.grievance.detailsSaved'));
    } catch (error) {
      notifyError(parseApiError(error));
    }
  };
  return (
    <SectionCard title={title}>
      <LegalDetailsForm
        kind={kind}
        t={t}
        saved={saved}
        saving={loading}
        updatedAt={saved.updated_at ? formatDateTime(new Date(saved.updated_at)) : ''}
        onSubmit={submit}
      />
    </SectionCard>
  );
}

/** Who runs Duncit and who answers its grievances, as Duncit publishes them. */
export default function GrievanceInfoPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<PublishedLegalDetails>(GRIEVANCE_OFFICER, {
    fetchPolicy: 'cache-and-network',
  });
  return (
    <Stack spacing={2}>
      <PageHeader title={t('legal.grievance.infoTitle')} subtitle={t('legal.grievance.infoSubtitle')} />
      <QueryGuard loading={loading && !data} error={error}>
        {() =>
          data && (
            <Stack spacing={2}>
              <DetailsSection
                kind="entity"
                title={t('legal.grievance.companyTitle')}
                document={SAVE_LEGAL_INFO}
                saved={data.legalInfo}
              />
              <DetailsSection
                kind="officer"
                title={t('legal.grievance.officerTitle')}
                document={SAVE_GRIEVANCE_OFFICER}
                saved={data.grievanceOfficer}
              />
              <AuditSection saved={data.legalInfo.dark_pattern_audit} />
            </Stack>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
