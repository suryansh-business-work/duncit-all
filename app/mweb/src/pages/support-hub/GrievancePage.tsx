import { useMemo, useState } from 'react';
import { gql } from '@apollo/client';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { companyDetails, grievanceOfficerDetails } from '@duncit/i18n';
import { fireAndForget, logs } from '@duncit/logs';
import {
  GRIEVANCE_OFFICER_SDL,
  LEGAL_INFO_AUDIT_SDL,
  MY_GRIEVANCES_SDL,
  SUBMIT_GRIEVANCE_SDL,
  grievanceDraftFromUser,
  grievanceSupportTicketOptions,
  type PublicGrievanceOfficer,
  type PublicLegalInfo,
  type SubmittedGrievance,
  type TrackedGrievance,
} from '@duncit/utils';
import SupportShell from './SupportShell';
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import AuditCertificateCard from './AuditCertificateCard';
import MyGrievancesCard from './MyGrievancesCard';
import PublishedDetailsCard from './PublishedDetailsCard';
import { MY_UNIFIED_SUPPORT_TICKETS } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { useUserInfo } from '../../user-info/useUserInfo';
import GrievanceForm, { GrievanceEscalationNotice, type GrievanceValues } from '../../forms/grievance';

const SUBMIT_GRIEVANCE = gql(SUBMIT_GRIEVANCE_SDL);
const GRIEVANCE_OFFICER = gql(GRIEVANCE_OFFICER_SDL);
const LEGAL_INFO = gql(LEGAL_INFO_AUDIT_SDL);
const MY_GRIEVANCES = gql(MY_GRIEVANCES_SDL);

/** Only the two fields the dropdown needs — the rest of the unified row is the
 *  All Support Tickets list's business. */
interface TicketRow {
  ticket_no: string;
  title: string;
}

/**
 * Raise a grievance — the mWeb twin of the native GrievanceScreen.
 *
 * The page says what happens to a grievance and by when, then takes it. The
 * person's own grievances, the officer and the company are published below.
 *
 * The reference number is what they leave with: it is on screen the moment the
 * grievance lands and in the email a second later, and it is the only thing
 * they can quote when they chase it.
 */
export default function GrievancePage() {
  const { t } = useTranslation();
  const [submit, { loading }] = useMutation<{ submitGrievance: SubmittedGrievance | null }>(SUBMIT_GRIEVANCE);
  const { data } = useQuery<{ grievanceOfficer: PublicGrievanceOfficer }>(GRIEVANCE_OFFICER);
  const { data: legalData } = useQuery<{ legalInfo: PublicLegalInfo }>(LEGAL_INFO);
  const { data: mineData, refetch: refetchMine } = useQuery<{ myGrievances: TrackedGrievance[] }>(MY_GRIEVANCES, {
    fetchPolicy: 'cache-and-network',
  });
  const { data: ticketData, loading: ticketsLoading } = useQuery<{
    myUnifiedSupportTickets: TicketRow[];
  }>(MY_UNIFIED_SUPPORT_TICKETS, { fetchPolicy: 'cache-and-network' });
  const [sent, setSent] = useState<SubmittedGrievance | null>(null);

  // Built by the shared helper so the option the native app stores and the one
  // mWeb stores are the same string (rule 40).
  const tickets = useMemo(
    () => grievanceSupportTicketOptions(ticketData?.myUnifiedSupportTickets ?? []),
    [ticketData]
  );
  const { me } = useUserInfo();
  const prefill = useMemo(() => (me ? grievanceDraftFromUser(me) : undefined), [me]);

  const onSubmit = async (values: GrievanceValues) => {
    const res = await submit({ variables: { input: { ...values, source: 'APP' } } });
    setSent(res.data?.submitGrievance ?? null);
    fireAndForget(refetchMine(), logs.mWeb, 'GrievancePage', 'refetchMine');
  };

  return (
    <SupportShell title={t('grievance.title')} backTo="/support">
      <Stack spacing={2} sx={{ pb: sent ? 0 : PINNED_BAR_ROOM }}>
        {sent ? (
          <>
            <Alert data-testid="grievance-sent" severity="success">
              <strong>{t('grievance.successTitle')}</strong>
              <div>{t('grievance.successBody')}</div>
              <div>
                {t('grievance.referenceLabel')}: <strong data-testid="grievance-reference">{sent.grievance_no}</strong>
              </div>
            </Alert>
            <DuncitButton
              data-testid="grievance-raise-another"
              variant="outlined"
              size="large"
              onClick={() => setSent(null)}
            >
              {t('grievance.raiseAnother')}
            </DuncitButton>
          </>
        ) : (
          <>
            <GrievanceEscalationNotice />
            <Paper data-testid="grievance-form-card" sx={{ ...SURFACE_SX, p: 2 }}>
              <GrievanceForm
                loading={loading}
                tickets={tickets}
                ticketsLoading={ticketsLoading}
                prefill={prefill}
                onSubmit={onSubmit}
              />
            </Paper>
          </>
        )}
        <MyGrievancesCard grievances={mineData?.myGrievances ?? []} />
        <PublishedDetailsCard
          testId="grievance-officer"
          title={t('grievance.officerTitle')}
          empty={t('grievance.officerEmpty')}
          details={grievanceOfficerDetails(t, data?.grievanceOfficer)}
        />
        <PublishedDetailsCard
          testId="grievance-company"
          title={t('grievance.company.title')}
          empty={t('grievance.company.empty')}
          details={companyDetails(t, legalData?.legalInfo)}
        />
        <AuditCertificateCard company={legalData?.legalInfo} />
        <Typography data-testid="grievance-helpline" variant="caption" sx={{ color: 'text.secondary' }}>
          {t('grievance.helpline')}
        </Typography>
      </Stack>
    </SupportShell>
  );
}
