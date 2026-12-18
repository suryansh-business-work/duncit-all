import { Accordion, AccordionDetails, AccordionSummary, Chip, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { isFeatureComingSoon, VENUE_PLAN_GROUPS, type VenuePlanOffer } from '@duncit/utils';
import { usePlanCopy } from './copy';

/** Every feature in plain words, grouped, each with the plan it starts in. */
export default function PlanFeatureList({ offers }: Readonly<{ offers: readonly VenuePlanOffer[] }>) {
  const { t } = usePlanCopy();
  const live = offers.flatMap((offer) => offer.live_features);
  return (
    <div data-testid="plan-features">
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
        {t('venuePlans.actions.allFeatures')}
      </Typography>
      {VENUE_PLAN_GROUPS.map((group) => (
        <Accordion key={group.key} disableGutters>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700 }}>{t(`venuePlans.groups.${group.key}`)}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack component="ul" spacing={2} sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {group.features.map((feature) => (
                <li key={feature.key}>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 600 }}>{t(`venuePlans.features.${feature.key}.title`)}</Typography>
                    <Chip size="small" label={t(`venuePlans.plans.${feature.from}.name`)} />
                    {isFeatureComingSoon(feature, live) ? <Chip size="small" variant="outlined" label={t('venuePlans.comingSoon')} /> : null}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {t(`venuePlans.features.${feature.key}.text`)}
                  </Typography>
                </li>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      ))}
    </div>
  );
}
