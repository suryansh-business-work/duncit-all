import { Alert, Card, CardContent, Link, Stack, Typography } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitButton } from '@duncit/buttons';
import { CopyButton } from '@duncit/ui';
import { planForFlag, VENUE_SMART_FLAGS, venuePosLink, type VenuePlanKey } from '@duncit/utils';
import { usePlanCopy } from './copy';

interface Props {
  venueId: string;
  /** The web app the link opens in: the Partners console or mWeb. */
  origin: string;
  /** The features of the venue's plan. */
  features: readonly string[];
}

const POS_PLAN: VenuePlanKey = planForFlag(VENUE_SMART_FLAGS.POS) as VenuePlanKey;

/** The venue's own address for the counter POS, to copy or open; a venue below Smart is told what it needs. */
export default function PosLinkCard({ venueId, origin, features }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const link = venuePosLink(origin, venueId);
  return (
    <Card variant="outlined" data-testid="pos-link">
      <CardContent>
        <Typography variant="h6" component="h2">
          {t('venuePlans.posLink.heading')}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t('venuePlans.posLink.body')}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
          <Link href={link} target="_blank" rel="noopener noreferrer" sx={{ wordBreak: 'break-all' }}>
            {link}
          </Link>
          <CopyButton
            text={link}
            label={t('venuePlans.posLink.copy')}
            doneMessage={t('venuePlans.posLink.copied')}
            failedMessage={t('venuePlans.posLink.copyFailed')}
          />
        </Stack>
        {features.includes(VENUE_SMART_FLAGS.POS) ? (
          <DuncitButton variant="outlined" href={link} target="_blank" rel="noopener noreferrer" startIcon={<OpenInNewIcon />} sx={{ mt: 1.5 }}>
            {t('venuePlans.posLink.open')}
          </DuncitButton>
        ) : (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {t('venuePlans.posLink.needsPlan', { vars: { plan: t(`venuePlans.plans.${POS_PLAN}.name`) } })}
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
