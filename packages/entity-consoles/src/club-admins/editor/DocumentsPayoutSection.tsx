import { Grid, Stack, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { RhfTextField } from '@duncit/forms';
import { RecordBankCheck } from '@duncit/verification/mui';
import { useTranslation } from '@duncit/shell';
import type { Control } from 'react-hook-form';
import SectionCard from '../../venues/detail/SectionCard';
import MediaUrlField from '../../venues/editor/fields/MediaUrlField';
import PayoutFields from '../../shared/PayoutFields';
import type { ClubAdminFormValues } from './types';

/**
 * A Club Admin's identity documents and the account their pay goes to — the same
 * fields a host's editor has, all optional. The ₹1 check reads the SAVED account,
 * so it is offered once the record exists and says so until the details are saved.
 */
export default function DocumentsPayoutSection({
  control,
  clubAdminId,
  onPick,
}: Readonly<{
  control: Control<ClubAdminFormValues>;
  /** Empty while appointing — there is no saved account to check yet. */
  clubAdminId: string;
  onPick: (folder?: string) => Promise<string | null>;
}>) {
  const { t } = useTranslation();
  const pickLabel = t('directory.venueEditor.upload');

  return (
    <SectionCard icon={<FactCheckIcon color="primary" />} title={t('directory.clubAdminEditor.documentsAndPayout')}>
      <Stack spacing={1.5}>
        <Grid container spacing={1.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <RhfTextField
              control={control}
              name="aadhar_number"
              label={t('directory.hostEditor.aadhaar')}
              size="small"
              hint={t('directory.hostEditor.aadhaarHint')}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <RhfTextField
              control={control}
              name="pan_number"
              label={t('directory.hostEditor.pan')}
              size="small"
              hint={t('directory.venueEditor.panHint')}
            />
          </Grid>
        </Grid>
        <MediaUrlField
          control={control}
          name="aadhar_image_url"
          label={t('directory.clubAdmins.aadhaarImage')}
          onPick={() => onPick('/club-admins/docs')}
          pickLabel={pickLabel}
        />
        <MediaUrlField
          control={control}
          name="pan_image_url"
          label={t('directory.clubAdmins.panImage')}
          onPick={() => onPick('/club-admins/docs')}
          pickLabel={pickLabel}
        />
        <MediaUrlField
          control={control}
          name="passport_photo_url"
          label={t('directory.hostEditor.passportPhoto')}
          onPick={() => onPick('/club-admins/photo')}
          pickLabel={pickLabel}
        />

        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
          {t('directory.venueEditor.payout')}
        </Typography>
        <PayoutFields control={control} prefix="bank_account" />
        {clubAdminId ? (
          <RecordBankCheck source="CLUB_ADMIN" recordId={clubAdminId} />
        ) : (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('verification.recordCheck.saveFirst')}
          </Typography>
        )}
      </Stack>
    </SectionCard>
  );
}
