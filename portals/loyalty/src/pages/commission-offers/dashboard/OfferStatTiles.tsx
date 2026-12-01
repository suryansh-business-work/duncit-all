import { useTheme } from '@mui/material/styles';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import GroupsIcon from '@mui/icons-material/Groups';
import HandshakeIcon from '@mui/icons-material/Handshake';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import MoneyOffIcon from '@mui/icons-material/MoneyOff';
import PaymentsIcon from '@mui/icons-material/Payments';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { EM_DASH } from '@duncit/table';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import StatTileGrid, { type StatTile } from '../../../components/StatTileGrid';
import { coinCount } from '../../duncit-coin/queries';
import { OFFER_PODS_PATH } from '../paths';
import type { CommissionOfferStats } from '../queries';

interface Props {
  stats?: CommissionOfferStats;
  /** The admin-configured currency symbol. */
  symbol: string;
  loading: boolean;
}

/** A count, or a dash until the stats are in. */
const count = (value?: number): string => (value == null ? EM_DASH : coinCount(value));

/**
 * The programme's headline numbers: who was given an offer, who used it, how
 * many paid nothing at all, and what Duncit did not earn. Money is counted once
 * a pod settles, so the pods still to run carry no figure.
 */
export default function OfferStatTiles({ stats, symbol, loading }: Readonly<Props>) {
  const { t } = useTranslation();
  const { palette } = useTheme();
  const money = (value?: number) => (value == null ? EM_DASH : formatMoney(value, { symbol }));

  const tiles: Omit<StatTile, 'loading'>[] = [
    {
      key: 'waived',
      label: t('loyalty.commissionOffers.tileWaived'),
      value: money(stats?.waived_duncit),
      hint: t('loyalty.commissionOffers.tileWaivedHint', { vars: { club: money(stats?.waived_club_admin) } }),
      icon: MoneyOffIcon,
      color: palette.error.main,
    },
    {
      key: 'used',
      label: t('loyalty.commissionOffers.tileUsed'),
      value: count(stats?.members_used),
      hint: t('loyalty.commissionOffers.tileUsedHint', { vars: { pct: stats?.adoption_pct ?? EM_DASH, invited: count(stats?.members_invited) } }),
      icon: TrendingUpIcon,
      color: palette.success.main,
    },
    {
      key: 'free',
      label: t('loyalty.commissionOffers.tileFree'),
      value: count(stats?.free_members),
      hint: t('loyalty.commissionOffers.tileFreeHint', { vars: { pods: count(stats?.free_pods), reduced: count(stats?.reduced_members) } }),
      icon: CardGiftcardIcon,
      color: palette.primary.main,
    },
    {
      key: 'pods',
      label: t('loyalty.commissionOffers.tilePods'),
      value: count(stats?.pods_total),
      hint: t('loyalty.commissionOffers.tilePodsHint', { vars: { settled: count(stats?.pods_settled), progress: count(stats?.pods_in_progress) } }),
      icon: EventAvailableIcon,
      color: palette.info.main,
      to: OFFER_PODS_PATH,
    },
    {
      key: 'invited',
      label: t('loyalty.commissionOffers.tileInvited'),
      value: count(stats?.members_invited),
      hint: t('loyalty.commissionOffers.tileInvitedHint', { vars: { hosts: count(stats?.hosts_invited), venues: count(stats?.venues_invited) } }),
      icon: GroupsIcon,
      color: palette.secondary.main,
    },
    {
      key: 'revenue',
      label: t('loyalty.commissionOffers.tileRevenue'),
      value: money(stats?.pod_revenue),
      hint: t('loyalty.commissionOffers.tileRevenueHint'),
      icon: PaymentsIcon,
      color: palette.info.main,
    },
    {
      key: 'earned',
      label: t('loyalty.commissionOffers.tileEarned'),
      value: money(stats?.host_earned),
      hint: t('loyalty.commissionOffers.tileEarnedHint', { vars: { venues: money(stats?.venue_earned) } }),
      icon: HandshakeIcon,
      color: palette.success.main,
    },
    {
      key: 'messages',
      label: t('loyalty.commissionOffers.tileMessages'),
      value: count(stats?.messages.email_sent),
      hint: t('loyalty.commissionOffers.tileMessagesHint', {
        vars: {
          whatsapp: count(stats?.messages.whatsapp_sent),
          failed: count(stats && stats.messages.email_failed + stats.messages.whatsapp_failed),
        },
      }),
      icon: MarkEmailReadIcon,
      color: palette.warning.main,
    },
  ];

  return <StatTileGrid tiles={tiles.map((tile) => ({ ...tile, loading }))} testIdPrefix="commission-offer-tile" />;
}
