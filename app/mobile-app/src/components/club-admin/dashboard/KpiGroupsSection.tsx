import { useState } from 'react';
import { XStack, YStack } from 'tamagui';
import {
  clubAdminGroupHeadings,
  clubAdminKpiLabels,
  clubAdminKpiValue,
  splitClubAdminKpiGroups,
  type ClubAdminKpiCard,
  type ClubAdminKpis,
} from '@duncit/utils';

import { GroupLabel } from '@/components/GroupLabel';
import { SeeMoreToggle, StatTile } from '@/components/studio';
import { useTranslation } from '@/hooks/useTranslation';

/** Two tiles a row, so each figure has room for its en-IN grouping. */
function pairs(cards: ClubAdminKpiCard[]): ClubAdminKpiCard[][] {
  const rows: ClubAdminKpiCard[][] = [];
  for (let index = 0; index < cards.length; index += 2) {
    rows.push(cards.slice(index, index + 2));
  }
  return rows;
}

/**
 * The four titled KPI groups — Overview leads, the other three open under
 * "See more". Which figures become tiles, in what order, which lead and how
 * each is written all come from @duncit/utils, so the Partners console, mWeb
 * and this screen read the same dashboard (rule 27). A short count reads
 * big; money, a rate or a rating keeps the size that never truncates.
 */
export function KpiGroupsSection({ kpis }: Readonly<{ kpis: ClubAdminKpis }>) {
  const { t } = useTranslation();
  const headings = clubAdminGroupHeadings(t);
  const labels = clubAdminKpiLabels(t);
  const [open, setOpen] = useState(false);
  const { key, more } = splitClubAdminKpiGroups(kpis);
  const groups = open ? [...key, ...more] : key;

  return (
    <YStack gap={24} testID="club-dashboard-kpis">
      {groups.map((group) => (
        <YStack key={group.key} gap={12} testID={`club-dashboard-group-${group.key}`}>
          <GroupLabel title={headings[group.key]} />
          {pairs(group.cards).map((row) => (
            <XStack key={row.map((card) => card.key).join('|')} gap={10}>
              {row.map((card) => (
                <StatTile
                  key={card.key}
                  label={labels[card.key].label}
                  hint={labels[card.key].hint}
                  value={clubAdminKpiValue(card, kpis.currency_symbol)}
                  size={card.kind === 'count' ? 'lg' : 'md'}
                />
              ))}
            </XStack>
          ))}
        </YStack>
      ))}
      <SeeMoreToggle
        open={open}
        onToggle={() => setOpen((shown) => !shown)}
        testID="club-dashboard-kpis-more"
        centered
      />
    </YStack>
  );
}
