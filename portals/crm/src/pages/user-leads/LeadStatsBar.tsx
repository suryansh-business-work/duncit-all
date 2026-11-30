import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Grid } from '@mui/material';
import PersonSearchIcon from '@mui/icons-material/PersonSearch';
import GroupsIcon from '@mui/icons-material/Groups';
import Diversity3Icon from '@mui/icons-material/Diversity3';
import ContactsIcon from '@mui/icons-material/Contacts';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation, type Translate } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { WA_LEAD_STATS, type WaLeadStats } from '../tools/whatsapp/whatsappQueries';

const cards = (t: Translate): { key: keyof WaLeadStats; label: string; icon: React.ReactNode }[] => [
  { key: 'total_leads', label: t('crm.common.totalLeads'), icon: <PersonSearchIcon /> },
  { key: 'total_communities', label: t('crm.common.communities'), icon: <Diversity3Icon /> },
  { key: 'total_groups', label: t('crm.common.groups'), icon: <GroupsIcon /> },
  { key: 'total_contacts', label: t('crm.common.contacts'), icon: <ContactsIcon /> },
];

/** Top-of-page dashboard counters. Refetches whenever `reloadKey` changes. */
export default function LeadStatsBar({ reloadKey }: Readonly<{ reloadKey: number }>) {
  const { t } = useTranslation();
  const { data, refetch } = useQuery<{ waLeadStats: WaLeadStats }>(WA_LEAD_STATS, {
    fetchPolicy: 'cache-and-network',
  });
  useEffect(() => {
    if (reloadKey > 0) fireAndForget(refetch(), logs.portal.crm, 'user-leads', 'stats');
  }, [reloadKey, refetch]);
  const stats = data?.waLeadStats;

  return (
    <Grid container spacing={1.5}>
      {cards(t).map((card) => (
        <Grid key={card.key} size={{ xs: 6, md: 3 }}>
          <StatCard
            layout="valueFirst"
            icon={card.icon}
            iconColor="primary.main"
            label={card.label}
            value={(stats?.[card.key] ?? 0).toLocaleString('en-IN')}
          />
        </Grid>
      ))}
    </Grid>
  );
}
