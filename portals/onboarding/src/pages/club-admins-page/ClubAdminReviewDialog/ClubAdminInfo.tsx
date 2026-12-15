import { Paper, Stack } from '@mui/material';
import { ImagePreview, InfoRow } from '@duncit/ui';
import { RecordBankCheck } from '@duncit/verification/mui';
import IdDocumentsReview from '../../../components/id-documents/IdDocumentsReview';
import { categoryPath, isActiveClubAdmin, type ClubAdminRow } from '../queries';
import { formatDate, useTranslation } from '@duncit/app-settings';

const dateLabel = (iso?: string | null) => (iso ? formatDate(iso) : '—');

/** Who the Club Admin is and where their request stands. */
export default function ClubAdminInfo({ active }: Readonly<{ active: ClubAdminRow }>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <InfoRow label={t('shell.common.name')} value={active.full_name || '—'} />
      <InfoRow label={t('shell.common.email')} value={active.email || '—'} />
      <InfoRow label={t('shell.common.phone')} value={active.phone || '—'} />
      <InfoRow label={t('onboarding.common.category')} value={categoryPath(active)} />
      <InfoRow
        label={t('onboarding.clubAdmins.assignedClubs')}
        value={active.assigned_clubs.map((c) => c.club_name).join(', ') || '—'}
      />
      <InfoRow label={t('shell.common.status')} value={isActiveClubAdmin(active) ? 'Active' : 'Inactive'} />
      <InfoRow label={t('onboarding.clubAdmins.dateJoined')} value={dateLabel(active.joined_at)} />
      <InfoRow label={t('onboarding.clubAdmins.request')} value={active.request_no || '—'} />
      {active.reviewer_notes && <InfoRow label={t('onboarding.clubAdmins.previousNotes')} value={active.reviewer_notes} />}
      <InfoRow label={t('onboarding.hostForm.aadharNumber')} value={active.aadhar_number || '—'} />
      <InfoRow label={t('onboarding.hostForm.panNumber')} value={active.pan_number || '—'} />
      <IdDocumentsReview docs={active.id_documents} />
      <InfoRow label={t('onboarding.bankAccountVerificationSection.accountHolderName')} value={active.bank_account?.account_holder_name || '—'} />
      <InfoRow
        label={t('onboarding.bankAccountVerificationSection.payoutMethod')}
        value={active.bank_account?.payout_method || '—'}
      />
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', py: 1 }}>
        {active.aadhar_image_url && <ImagePreview src={active.aadhar_image_url} label={t('onboarding.hostForm.aadharImage')} />}
        {active.pan_image_url && <ImagePreview src={active.pan_image_url} label={t('onboarding.hostForm.panImage')} />}
        {active.passport_photo_url && <ImagePreview src={active.passport_photo_url} label={t('onboarding.common.passportPhoto')} />}
      </Stack>
      <RecordBankCheck source="CLUB_ADMIN" recordId={active.id} />
    </Paper>
  );
}
