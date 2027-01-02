import { Divider, Grid, Stack, Typography } from '@mui/material';
import VerifiedIcon from '@mui/icons-material/Verified';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { RecordBankCheck } from '@duncit/verification/mui';
import type { Control } from 'react-hook-form';
import SectionCard from '../../../venues/detail/SectionCard';
import PayoutFields from '../../../shared/PayoutFields';
import PricingInclusionSection from '../../../shared/PricingInclusionSection';
import StatusFields from '../../../shared/StatusFields';
import { lifecycleOptions } from '../../../shared/lifecycleOptions';
import type { HostFormValues } from '../types';

/**
 * The host's review state, their live switch, their commission and their payout.
 *
 * The commission sits beside the status because it is the figure settlement
 * reads at the end of a pod, and the person changing a host's status is the
 * person who should see it. 0 inherits the platform default — it is not "no
 * commission". The second rate applies to pods at the host's own venue. The monthly venue Pod Request limit beside it is admin-only
 * governance too: empty = the default of 10. Below them, the host's own
 * venue-offer pricing switches (GST and Duncit's commission inside the offered
 * price or on top), which win over the venue's for the offers this host sends.
 */
export default function StatusSection({
  control,
  canGovern,
  hostId = '',
}: Readonly<{ control: Control<HostFormValues>; canGovern: boolean; hostId?: string }>) {
  const { t } = useTranslation();

  return (
    <SectionCard
      icon={<VerifiedIcon color="primary" />}
      title={t('directory.hostEditor.statusAndMoney')}
    >
      <Stack spacing={1.5}>
        <StatusFields
          control={control}
          statusName="status"
          activeName="is_active"
          statusLabel={t('directory.venueEditor.status')}
          options={lifecycleOptions(t)}
          activeLabel={t('directory.hostEditor.isActive')}
          deactivateWarning={t('directory.hostEditor.deactivateWarning')}
          canGovern={canGovern}
          governedByNote={t('directory.venueEditor.governedBy')}
          extraFields={
            <>
              <Grid size={{ xs: 12, md: 4 }}>
                <RhfTextField
                  control={control}
                  name="host_commission_pct"
                  label={t('directory.hostEditor.colCommission')}
                  size="small"
                  type="number"
                  disabled={!canGovern}
                  hint={t('directory.hostEditor.commissionHint')}
                  data-testid="host-editor-commission"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <RhfTextField
                  control={control}
                  name="own_venue_commission_pct"
                  label={t('directory.hostEditor.ownVenueRate')}
                  size="small"
                  type="number"
                  disabled={!canGovern}
                  hint={t('directory.hostEditor.ownVenueRateHint')}
                  data-testid="host-editor-own-commission"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <RhfTextField
                  control={control}
                  name="venue_requests_limit_override"
                  label={t('podRequests.hostLimitLabel')}
                  size="small"
                  type="number"
                  disabled={!canGovern}
                  hint={t('podRequests.overrideHint')}
                />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <RhfTextField
                  control={control}
                  name="pod_min_advance_days_override"
                  label={t('directory.hostEditor.minAdvanceDaysLabel')}
                  size="small"
                  type="number"
                  disabled={!canGovern}
                  hint={t('directory.hostEditor.minAdvanceDaysHint')}
                  data-testid="host-editor-min-advance-days"
                />
              </Grid>
            </>
          }
        />
        <PricingInclusionSection
          control={control}
          level="HOST"
          canGovern={canGovern}
          idPrefix="host-editor-pricing-inclusion"
        />

        <Divider />
        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
          {t('directory.venueEditor.payout')}
        </Typography>
        <PayoutFields control={control} prefix="bank_account" />
        {hostId ? <RecordBankCheck source="HOST" recordId={hostId} /> : null}
      </Stack>
    </SectionCard>
  );
}
