import { useMemo, useState } from 'react';
import { companyDetails, grievanceOfficerDetails } from '@duncit/i18n';
import { spacing } from '@duncit/auth-tokens';
import { Text } from 'tamagui';
import {
  grievanceDraftFromUser,
  grievanceSupportTicketOptions,
  type SubmittedGrievance,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { AuditCertificateCard } from '@/components/support/grievance/AuditCertificateCard';
import { GrievanceEscalationNotice } from '@/components/support/grievance/GrievanceEscalationNotice';
import { GrievanceForm } from '@/components/support/grievance/GrievanceForm';
import { MyGrievancesCard } from '@/components/support/grievance/MyGrievancesCard';
import { PublishedDetailsCard } from '@/components/support/grievance/PublishedDetailsCard';
import type { GrievanceValues } from '@/components/support/grievance/grievance.types';
import { submitGrievance, useGrievanceDesk } from '@/hooks/useGrievance';
import { useTranslation } from '@/hooks/useTranslation';
import { useUnifiedTickets } from '@/hooks/useUnifiedTickets';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useMeStore } from '@/stores/me.store';

/**
 * Raise a grievance — the RN twin of mWeb's /support/grievance page.
 *
 * The screen says what happens to a grievance and by when, then takes it. The
 * person's own grievances, the officer and the company are published below.
 *
 * The reference number is what the person leaves with: on screen the moment
 * the grievance lands, in the email a second later, and the only thing they
 * can quote when they chase it.
 */
export function GrievanceScreen() {
  const { t } = useTranslation();
  const { officer, company, mine, refetch } = useGrievanceDesk();
  // The same list "All Support Tickets" shows — tickets, SOS, callbacks, chats.
  const { rows, isLoading: ticketsLoading } = useUnifiedTickets();
  const [sent, setSent] = useState<SubmittedGrievance | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Built by the shared helper so the option this app stores and the one mWeb
  // stores are the same string (rule 40).
  const tickets = useMemo(() => grievanceSupportTicketOptions(rows), [rows]);
  const me = useMeStore((s) => s.data?.me);
  const prefill = useMemo(() => (me ? grievanceDraftFromUser(me) : undefined), [me]);

  const onSubmit = async (values: GrievanceValues) => {
    setSubmitting(true);
    setError('');
    try {
      setSent(await submitGrievance(values));
      refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('grievance.failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const published = (
    <>
      <MyGrievancesCard grievances={mine} />
      <PublishedDetailsCard
        testID="grievance-officer"
        title={t('grievance.officerTitle')}
        empty={t('grievance.officerEmpty')}
        details={grievanceOfficerDetails(t, officer)}
      />
      <PublishedDetailsCard
        testID="grievance-company"
        title={t('grievance.company.title')}
        empty={t('grievance.company.empty')}
        details={companyDetails(t, company)}
      />
      <AuditCertificateCard company={company} />
      <Text testID="grievance-helpline" fontSize={12} color="$muted">
        {t('grievance.helpline')}
      </Text>
    </>
  );

  return (
    <StackScreen title={t('grievance.title')} testID="grievance-screen">
      {sent ? (
        <RefreshScrollView contentContainerStyle={{ ...PAGE_CONTENT, gap: spacing.lg }}>
          <SurfaceCard testID="grievance-sent" gap={spacing.sm}>
            <Text fontSize={16} fontWeight="600" color="$color">
              {t('grievance.successTitle')}
            </Text>
            <Text fontSize={13} color="$muted">
              {t('grievance.successBody')}
            </Text>
            <Text fontSize={13} color="$muted">
              {t('grievance.referenceLabel')}
            </Text>
            <Text fontSize={18} fontWeight="700" color="$color" testID="grievance-reference">
              {sent.grievance_no}
            </Text>
            <DuncitButton
              testID="grievance-raise-another"
              variant="soft"
              tone="neutral"
              fullWidth
              label={t('grievance.raiseAnother')}
              onPress={() => setSent(null)}
            />
          </SurfaceCard>
          {published}
        </RefreshScrollView>
      ) : (
        <GrievanceForm
          header={<GrievanceEscalationNotice />}
          footer={published}
          submitting={submitting}
          errorMessage={error}
          tickets={tickets}
          ticketsLoading={ticketsLoading}
          prefill={prefill}
          onSubmit={onSubmit}
        />
      )}
    </StackScreen>
  );
}
