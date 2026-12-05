import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import type { FunnelLost, FunnelTypeSummary } from '../../api/leadStages.gql';
import StageToneDot from '../../components/StageToneDot';
import { LEAD_KIND_LABEL_KEY } from '../../lib/leadKinds';
import { percentText } from './funnelFormat';

/** Where leads are lost: one row per Lost stage. */
export function FunnelLostCard({ lost }: Readonly<{ lost: readonly FunnelLost[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('crmFunnel.funnel.lost.title')}>
      {lost.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('crmFunnel.funnel.lost.none')}
        </Typography>
      ) : (
        <Stack component="ul" spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="funnel-lost">
          {lost.map((row) => (
            <Stack component="li" key={row.name} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <StageToneDot tone={row.tone} />
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
                {row.name}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {t('crmFunnel.common.leads', { count: row.count })}
              </Typography>
            </Stack>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}

/** All lead types tab: each type's leads, wins and lead-to-win rate. */
export function FunnelByTypeCard({ rows }: Readonly<{ rows: readonly FunnelTypeSummary[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('crmFunnel.funnel.byType.title')}>
      <Stack component="ul" spacing={1.25} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="funnel-by-type">
        {rows.map((row) => (
          <Box component="li" key={row.entity_type}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {t(LEAD_KIND_LABEL_KEY[row.entity_type])}
            </Typography>
            <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1, m: 0 }}>
              {[
                { label: t('crmFunnel.funnel.byType.leads'), value: String(row.leads) },
                { label: t('crmFunnel.funnel.byType.won'), value: String(row.won) },
                { label: t('crmFunnel.funnel.byType.conversion'), value: percentText(t, row.conversion_rate) },
              ].map((item) => (
                <div key={item.label}>
                  <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
                    {item.label}
                  </Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>
                    {item.value}
                  </Typography>
                </div>
              ))}
            </Box>
          </Box>
        ))}
      </Stack>
    </SectionCard>
  );
}
