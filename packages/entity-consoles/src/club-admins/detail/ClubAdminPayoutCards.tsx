import { Grid } from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import { RecordBankCheck } from '@duncit/verification/mui';
import { useTranslation } from '@duncit/shell';
import SectionCard from '../../venues/detail/SectionCard';
import DocLink from '../../shared/DocLink';
import Fact from '../../shared/Fact';
import type { ClubAdminDetail } from '../queries';

/**
 * The Club Admin's identity documents and where their pay goes — the same two
 * cards a host's record shows, with the ₹1 check of the saved account under the
 * payout facts.
 */
export default function ClubAdminPayoutCards({ admin }: Readonly<{ admin: ClubAdminDetail }>) {
  const { t } = useTranslation();
  const bank = admin.bank_account;

  return (
    <>
      <SectionCard icon={<FactCheckIcon color="primary" />} title={t('directory.hostEditor.verification')}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 3 }}>
            <Fact label={t('directory.hostEditor.aadhaar')} value={admin.aadhar_number} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <DocLink label={t('directory.clubAdmins.aadhaarImage')} url={admin.aadhar_image_url} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <Fact label={t('directory.hostEditor.pan')} value={admin.pan_number} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <DocLink label={t('directory.clubAdmins.panImage')} url={admin.pan_image_url} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <DocLink label={t('directory.hostEditor.passportPhoto')} url={admin.passport_photo_url} />
          </Grid>
        </Grid>
      </SectionCard>

      <SectionCard icon={<AccountBalanceIcon color="primary" />} title={t('directory.venueEditor.payout')}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 3 }}>
            <Fact label={t('directory.venueEditor.payoutMethod')} value={bank.payout_method ?? ''} />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <Fact label={t('directory.venueEditor.accountHolder')} value={bank.account_holder_name} />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}>
            <Fact label={t('directory.venueEditor.accountNumber')} value={bank.account_number} />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}>
            <Fact label={t('directory.venueEditor.ifsc')} value={bank.ifsc_code} />
          </Grid>
          <Grid size={{ xs: 12, md: 2 }}>
            <Fact label={t('directory.venueEditor.upi')} value={bank.upi_id} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <RecordBankCheck source="CLUB_ADMIN" recordId={admin.id} />
          </Grid>
        </Grid>
      </SectionCard>
    </>
  );
}
