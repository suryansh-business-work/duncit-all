import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link, List, ListItem, ListItemText } from '@mui/material';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import ChartCard from '../../../components/ChartCard';
import { coinCount } from '../../duncit-coin/queries';
import { discountLabel, kindLabels, stateLabels } from '../labels';
import { offerPath } from '../paths';
import type { OfferCampaignStats, OfferTopMember } from '../queries';

/** One ranked row. A ranking, so it is an ordered list for screen readers too. */
function Ranking({ rows }: Readonly<{ rows: { key: string; primary: ReactNode; secondary: string }[] }>) {
  const last = rows.length - 1;
  return (
    <List component="ol" dense disablePadding>
      {rows.map((row, rank) => (
        <ListItem key={row.key} disableGutters divider={rank < last}>
          <ListItemText
            primary={row.primary}
            secondary={row.secondary}
            slotProps={{ primary: { variant: 'body2', noWrap: true, sx: { fontWeight: 700 } } }}
          />
        </ListItem>
      ))}
    </List>
  );
}

interface CampaignProps {
  campaigns: OfferCampaignStats[];
  symbol: string;
  loading: boolean;
}

/** The campaigns, the ones that cost most first, each opening its own page. */
export function OfferCampaigns({ campaigns, symbol, loading }: Readonly<CampaignProps>) {
  const { t } = useTranslation();
  const states = stateLabels(t);
  return (
    <ChartCard
      title={t('loyalty.commissionOffers.campaignsTitle')}
      caption={t('loyalty.commissionOffers.campaignsCaption')}
      hasData={campaigns.length > 0}
      loading={loading}
      emptyText={t('loyalty.commissionOffers.empty')}
    >
      <Ranking
        rows={campaigns.map((row, rank) => ({
          key: row.offer_id,
          primary: (
            <Link component={RouterLink} to={offerPath(row.offer_id)} underline="hover">
              {`${rank + 1}. ${row.name}`}
            </Link>
          ),
          secondary: t('loyalty.commissionOffers.campaignLine', {
            vars: {
              state: states[row.state],
              discount: discountLabel(row.discount_pct, t),
              used: coinCount(row.members_used),
              members: coinCount(row.members),
              pct: row.adoption_pct,
              pods: coinCount(row.pods),
              waived: formatMoney(row.waived, { symbol }),
            },
          }),
        }))}
      />
    </ChartCard>
  );
}

interface MembersProps {
  members: OfferTopMember[];
  symbol: string;
  loading: boolean;
}

/** The hosts and venues that gained most. */
export function OfferTopMembers({ members, symbol, loading }: Readonly<MembersProps>) {
  const { t } = useTranslation();
  const kinds = kindLabels(t);
  return (
    <ChartCard
      title={t('loyalty.commissionOffers.topTitle')}
      caption={t('loyalty.commissionOffers.topCaption')}
      hasData={members.length > 0}
      loading={loading}
      emptyText={t('loyalty.commissionOffers.usageEmpty')}
    >
      <Ranking
        rows={members.map((row, rank) => ({
          key: `${row.kind}:${row.user_id}:${row.venue_name}`,
          primary: `${rank + 1}. ${row.venue_name || row.name || row.user_id}`,
          secondary: t('loyalty.commissionOffers.topLine', {
            vars: { kind: kinds[row.kind], pods: coinCount(row.pods), waived: formatMoney(row.waived, { symbol }) },
          }),
        }))}
      />
    </ChartCard>
  );
}
