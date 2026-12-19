import type { ReactNode } from 'react';
import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { isFeatureComingSoon, planOwnFeatures, VENUE_PLAN_KEYS, venuePlanRank, venuePlanRupees, type VenuePlanKey, type VenuePlanOffer } from '@duncit/utils';
import { usePlanCopy } from './copy';

interface Props {
  offers: readonly VenuePlanOffer[];
  /** The plan a venue is on, drawn with a thicker border; none on a plain price list. */
  current?: VenuePlanKey;
  /** The card's button, or nothing. */
  renderAction: (offer: VenuePlanOffer) => ReactNode;
}

/** The four plans side by side: the price, what each adds to the one before it, and the card's action. */
export default function PlanCards({ offers, current, renderAction }: Readonly<Props>) {
  const { t } = usePlanCopy();
  return (
    // As many cards a row as the page has room for: one on a phone, four on the console.
    <Box component="ul" sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', listStyle: 'none', p: 0, m: 0 }}>
      {offers.map((offer) => {
        const below = VENUE_PLAN_KEYS[venuePlanRank(offer.plan) - 1];
        const name = t(`venuePlans.plans.${offer.plan}.name`);
        return (
          <li key={offer.plan}>
            <Card
              variant="outlined"
              data-testid={`plan-card-${offer.plan}`}
              aria-current={offer.plan === current ? 'true' : undefined}
              sx={{ height: '100%', borderColor: offer.plan === current ? 'primary.main' : undefined, borderWidth: offer.plan === current ? 2 : 1 }}
            >
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <div>
                  <Typography variant="h6" component="h3" sx={{ fontWeight: 800 }}>
                    {name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t(`venuePlans.plans.${offer.plan}.tagline`)}
                  </Typography>
                </div>
                <div>
                  <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                    {venuePlanRupees(offer.annual_price_paise)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('venuePlans.perYear')}
                    {offer.gst_pct > 0 && offer.annual_price_paise > 0 ? `, ${t('venuePlans.plusGst', { vars: { pct: offer.gst_pct } })}` : ''}
                  </Typography>
                </div>
                {renderAction(offer)}
                {below ? (
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {t('venuePlans.everythingIn', { vars: { plan: t(`venuePlans.plans.${below}.name`) } })}
                  </Typography>
                ) : null}
                <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0 }}>
                  {planOwnFeatures(offer.plan).map((feature) => (
                    <Stack key={feature.key} component="li" direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                      <CheckIcon color="success" fontSize="small" aria-hidden />
                      <Typography variant="body2" component="div">
                        {t(`venuePlans.features.${feature.key}.title`)}
                        {isFeatureComingSoon(feature, offer.live_features) ? (
                          <Chip size="small" variant="outlined" label={t('venuePlans.comingSoon')} sx={{ ml: 1 }} />
                        ) : null}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          </li>
        );
      })}
    </Box>
  );
}
